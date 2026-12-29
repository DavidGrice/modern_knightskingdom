// Those one meets in peace, on foot: a pilgrim who has lost his way, somebody hungry and who that was, a minstrel, a family
// looking for a home, a fire by night, the crown's patrol.
import { mulberry32, pickWith } from '@/lib/rng';
import { capital } from '@/lib/words';
import { audio } from '@/lib/audio';
import { combatState } from '../../combat';
import { roadEntry } from '../../data/road';
import { playerState } from '../../playerState';
import { useGameStore } from '../../store/gameStore';
import { KIND_FIGURE } from '../../data/enemies';
import { freshNews } from '../news';
import { ANSEL, somebody } from '../people';
import { HURRY, STEP, WALK, type Scene } from '../scene';
import type { Choice, Folk, Meeting } from '../types';
import { away } from '../spots';
import { bearing, landmarksIn, turned, whereIs } from '../ways';

/** the same person again, as long as the day they were first met is remembered */
const theOneOf = (day: number) => somebody(mulberry32(day * 7919 + 17), 'pilgrim');

/** they walk on, with a word to go */
const goOn = (s: Scene, f: Folk, words?: string) => { if (words) s.say(f, words); s.leave(f); s.end(); };

/** nobody asks the way to what is nearer than this (metres) */
const FAR_OFF = 35;

export const pilgrim: Meeting = {
  id: 'pilgrim', tone: 'calm', rest: 3,
  chance: ({ night }) => (night > 0.6 ? 0.3 : 1),
  begin(s) {
    const again = s.since('misled') < Infinity;
    const f = s.person({ name: ANSEL.name, what: 'a pilgrim, somewhat lost', look: ANSEL });
    s.stand(f, { clip: 'anim_r_lookleft' });
    // a place that is some way off, or the farthest there is
    const places = landmarksIn(s.world, s.now.quests).sort((a, b) => away(b, f) - away(a, f)), far = places.filter((p) => away(p, f) > FAR_OFF);
    const to = far.length ? pickWith(s.rnd, far) : places[0];
    const right = bearing(f, to), wrong = turned(right, s.rnd() < 0.5 ? 3 : -3), other = turned(right, 2 * (s.rnd() < 0.5 ? 1 : -1));
    s.offer(f, 'Talk to the pilgrim', 'ask');
    const point = (b: string): Choice => ({
      words: `${capital(b)}.`, mark: 'pin',
      does: () => {
        if (b === right) { s.note('misled', null); return 'thanks'; }
        s.note('misled');
        s.gesture(f, 'anim_r_acknowledge', 1.4);
        goOn(s, f, `${capital(b)}! Bless you. ${capital(b)} it is.`);
        return undefined;
      },
    });
    return {
      pages: {
        ask: () => ({
          words: `${again ? 'You! I have seen a great deal of country because of you, friend, and none of it was on my way. Let us try once more.' : 'Peace be with you. I have walked in a circle since breakfast, and I am beginning to know the trees by name.'} Which way is ${to.name} from here?`,
          choices: [right, wrong, other].sort().map(point),
          leave: () => goOn(s, f, 'Never mind. Heaven will know, if I ask politely.'),
        }),
        thanks: () => ({
          words: `${capital(right)}, of course! And I have been looking at the sun all day. Take this for the road, it has kept me on my feet since the ruins.`,
          choices: [{ words: 'Go well, Brother.', mark: 'hand' }],
          leave: () => { s.give({ potion_heal: 1 }); s.tell('Brother Ansel gives you a Healing Draught.', true, 'herb'); s.gesture(f, 'anim_r_congratulate', 2); goOn(s, f); },
        }),
      },
    };
  },
};

export const hungry: Meeting = {
  id: 'hungry', tone: 'calm', rest: 4,
  chance: ({ road }) => (road.notes.fed === undefined ? 1 : 0),
  begin(s) {
    const day = s.now.day, who = theOneOf(day);
    const f = s.person({ name: who.name, what: 'thin as a rake', look: who.look });
    s.stand(f, { clip: 'anim_c_sad' });
    s.offer(f, `Talk to ${who.name}`, 'ask');
    const thank = () => { s.note('fed', day); s.gesture(f, 'anim_c_pleased', 2.2); };
    return {
      pages: {
        ask: () => {
          const food = (['bread', 'pottage', 'cooked_fish', 'fish_stew'] as const).find((id) => s.has({ [id]: 1 }));
          const called = { bread: 'loaf of bread', pottage: 'bowl of pottage', cooked_fish: 'cooked fish', fish_stew: 'fish stew' };
          return {
            words: 'I will not lie to you. I have had three turnips since Sunday, and one of them was a stone. If you have anything to spare, I will remember it.',
            choices: [
              ...(food ? [{ words: `Give your ${called[food]}.`, mark: 'bread', does: () => { s.take({ [food]: 1 }); thank(); return 'fed'; } } as const] : []),
              ...(s.has({ gold: 5 }) ? [{ words: 'Give 5 gold.', mark: 'coin', does: () => { s.take({ gold: 5 }); thank(); return 'paid'; } } as const] : []),
              { words: 'I have nothing for you.', mark: 'close', does: () => { goOn(s, f, 'No. Well. Go well all the same.'); } },
            ],
            leave: () => goOn(s, f),
          };
        },
        fed: () => ({ words: `You are an honest soul. I am off to the south for work, but I come back this way. ${who.name} does not forget a meal.`, choices: [{ words: 'Eat slowly.', mark: 'hand' }], leave: () => goOn(s, f) }),
        paid: () => ({ words: `Five! I shall buy bread, and I shall sit down to eat it. ${capital(who.name)} does not forget, you will see.`, choices: [{ words: 'Look after yourself.', mark: 'hand' }], leave: () => goOn(s, f) }),
      },
    };
  },
};

export const grateful: Meeting = {
  id: 'grateful', tone: 'calm', rest: 1,
  chance: ({ road, day }) => (day - (road.notes.fed ?? Infinity) >= 2 ? 3 : 0),
  begin(s) {
    const who = theOneOf(s.now.road.notes.fed), f = s.person({ name: who.name, what: 'well fed', look: who.look });
    s.stand(f, { clip: 'anim_r_regalwave' });
    s.offer(f, `Talk to ${who.name}`, 'thanks');
    let called = false;
    const settled = () => { s.note('fed', null); s.gesture(f, 'anim_r_congratulate', 2); goOn(s, f); };
    return {
      each: () => {
        if (called || s.far(f) > 16) return;
        called = true;
        s.say(f, 'There you are! I have been asking for you at every gate.');
        s.comeUp(f, HURRY, 2.4, 25, () => {}, () => {});
      },
      pages: {
        thanks: () => ({
          words: 'You fed me when I had nothing, so I went and got something. A smith took me on, and he pays in iron as much as in coin. Half of it is yours. No, do not argue, I have practiced this speech.',
          choices: [
            { words: 'Thank you, friend.', mark: 'gold', does: () => { s.give({ gold: 20, iron_bar: 3 }); s.tell(`${who.name} gives you 20 gold and 3 iron bars.`, true, 'coin'); settled(); } },
            { words: 'Keep it. You earned it.', mark: 'hand', does: () => { s.note('kind'); return 'kept'; } },
          ],
        }),
        kept: () => ({ words: 'Then I will do for the next one what you did for me. That was the end of my speech, and it was a good deal longer.', choices: [{ words: 'Go well.', mark: 'hand' }], leave: settled }),
      },
    };
  },
};

export const minstrel: Meeting = {
  id: 'minstrel', tone: 'calm', rest: 3,
  chance: ({ rain }) => (rain > 0.4 ? 0.2 : 0.9),
  begin(s) {
    const who = somebody(s.rnd, 'bright'), f = s.person({ name: who.name, what: 'a minstrel', look: who.look });
    s.stand(f, { clip: 'anim_r_announce' });
    s.offer(f, 'Talk to the minstrel', 'hail');
    let sang = false, heard = false;
    const told = new Set<string>();
    const verse = (): string => {
      const { name, rank } = s.now, st = useGameStore.getState();
      if (st.blackDragonRouted) return `The black one came with wings of night,\nand every candle shook for fright.\nBut ${name} only strung the bow,\nand sent it home, a little slow.`;
      if (st.defeatedCedric) return `The Bull he had an iron crown,\na bigger voice, a darker frown.\nThen ${name} walked up to his door.\nHe does not bellow any more.`;
      if (st.dragonRouted) return `A dragon came to look for tea,\nand found a bolt behind its knee.\nIt flew off north and told its mother,\nand ${name} waits for yet another.`;
      if (rank >= 3) return `Sir This, Sir That, they ride and shine,\nand ask you for the better wine.\nBut ${name}, when the roof fell through,\ngot off the horse and mended you.`;
      if (rank >= 1) return `A little house, a little wall,\na little pig who ate it all.\nSaid ${name}, picking up the bricks:\nthat is the sort of thing one fixes.`;
      return `Of ${name} no one sings a word.\nI looked it up. I have not heard\nof any deed. But I suppose\na song begins with muddy toes.`;
    };
    const pays = (): Choice[] => (s.has({ gold: 3 }) ? [{ words: 'Give 3 gold.', mark: 'coin', does: () => { s.take({ gold: 3 }); s.note('song'); s.gesture(f, 'anim_r_congratulate', 2); goOn(s, f, 'I shall sing it in every town from here to the sea!'); } }] : []);
    return {
      each: () => {
        if (heard || s.far(f) > 14) return;
        heard = true;
        s.say(f, 'Songs for a coin! Sad ones for two!');
      },
      pages: {
        hail: () => ({
          words: 'A listener! Two feet, two ears, that is all I ask of an audience. What will it be? I have songs about everybody.',
          choices: [
            { words: 'Sing one about me.', mark: 'star', does: () => 'song' },
            { words: 'What do they say in the taverns?', mark: 'people', does: () => 'gossip' },
            { words: 'Another day.', mark: 'close' },
          ],
          leave: () => goOn(s, f, 'Another day! That is the saddest song there is.'),
        }),
        song: () => {
          sang = true;
          return {
            words: verse(),
            choices: [
              ...pays(),
              { words: 'And what do they say in the taverns?', mark: 'people', does: () => 'gossip' },
              { words: 'That is quite enough.', mark: 'close' },
            ],
            leave: () => goOn(s, f, 'Critics. Everywhere, critics.'),
          };
        },
        gossip: () => ({
          words: freshNews(s.now, told, s.rnd) ?? 'Nothing at all, and they say it for hours.',
          choices: [...(sang ? pays() : [{ words: 'And now one about me.', mark: 'star', does: () => 'song' } as const]), { words: 'Good to know.', mark: 'hand' }],
          leave: () => goOn(s, f),
        }),
      },
    };
  },
};

export const settler: Meeting = {
  id: 'settler', tone: 'calm', rest: 4,
  chance: ({ room }) => (room ? 1.2 : 0),
  begin(s) {
    const who = somebody(s.rnd, 'plain', undefined, useGameStore.getState().villagers.map((v) => v.name));
    const f = s.person({ name: who.name, what: 'looking for a home', look: who.look });
    const crate = s.thing([{ what: 'crate', x: 1.2, z: 0, yaw: 0.4 }], f);
    s.offer(f, `Talk to ${who.name}`, 'ask');
    const welcome = (words: string): Choice => ({ words, mark: 'keep', does: () => {
      const { name: _, ...look } = who.look;
      // (from here, at home; from another world by the road, as everybody comes)
      if (!useGameStore.getState().takeInTraveler(who.name, look, s.world === null ? f : roadEntry())) return 'full';
      s.clear(crate);
      if (s.world === null) s.vanish(f); else s.leave(f, HURRY);
      s.end();
      return undefined;
    } });
    const bye = () => { s.clear(crate); goOn(s, f, 'Then I will ask at the next one. There is always a next one.'); };
    return {
      pages: {
        ask: () => ({
          words: 'Is it true that there is a homestead where they build in brick and nobody asks where you were born? My house went to the raiders and my field to the river. I can work, and I sing only when I am alone.',
          choices: [welcome('There is a bed for you.'), { words: 'What can you do?', mark: 'hammer', does: () => 'work' }, { words: 'We have no room.', mark: 'close' }],
          leave: bye,
        }),
        work: () => ({
          words: 'Whatever wants doing. I have cut wood, broken stone and sat up with a sick cow. The cow lived. I do not say that to boast, but she did. This crate is all I have, and it is empty. I carry it to look settled.',
          choices: [welcome('Then come and live with us.'), { words: 'I wish you luck.', mark: 'hand' }],
          leave: bye,
        }),
        full: () => ({ words: 'All the beds are taken? Do not be sorry. I shall walk on and say that I was asked.', choices: [{ words: 'Come again.', mark: 'hand' }], leave: () => { s.clear(crate); goOn(s, f); } }),
      },
    };
  },
};

/** what sitting by their fire gives back (hearts) */
const REST = 8;

export const campfire: Meeting = {
  id: 'campfire', tone: 'calm', rest: 2, room: 4.5,
  chance: ({ night, rain }) => (night > 0.55 && rain < 0.4 ? 3 : 0),
  begin(s) {
    const host = somebody(s.rnd), other = somebody(s.rnd, 'plain', undefined, [host.name]), told = new Set<string>(), fire = s.room();
    s.thing([
      { what: 'tent', x: -3.1, z: 0.4, yaw: Math.PI / 2 }, { what: 'bench', x: 1.7, z: 0, yaw: 0 }, { what: 'barrel', x: 2.6, z: 2.4 }, { what: 'hay', x: -1.6, z: 2.6, yaw: 0.6 },
    ], fire, { fire: true, yaw: 0 });
    const f = s.person({ name: host.name, what: 'camping for the night', look: host.look }, { x: fire.x + 0.6, z: fire.z + 1.7 }, fire);
    s.stand(f, { clip: 'anim_r_think' });
    const g = s.person({ name: other.name, what: 'camping for the night', look: other.look, held: 'seated' }, { x: fire.x + 1.7, z: fire.z }, fire);
    s.stand(g, { heedless: true });
    s.offer(f, 'Join them by the fire', 'hail');
    let hailed = false, ate = false;
    const tale = () => freshNews(s.now, told, s.rnd) ?? 'And that is how it ended, and if the bear did not die, it is living there still.';
    return {
      each: () => {
        // in the morning they are off
        if (s.now.night < 0.3 && !s.talking) { s.end(); return; }
        if (hailed || s.far(f) > 13) return;
        hailed = true;
        s.gesture(f, 'anim_r_regalwave', 2);
        s.say(f, 'Hello there! Come to the light, where we can see that you are nobody.');
      },
      pages: {
        hail: () => ({
          words: `Sit down, the night is long and the pot is full. This is ${other.name}, who tells the same story every evening.`,
          choices: [
            ...(ate ? [] : [{ words: 'Sit down and eat.', mark: 'flame', does: () => {
              ate = true;
              combatState.hp = Math.min(combatState.maxHp, combatState.hp + REST);
              combatState.stamina = combatState.maxStamina;
              audio.play('flame', 0.5);
              return 'eaten';
            } } as const]),
            { words: 'Let me hear the story.', mark: 'book', does: () => 'tale' },
            { words: 'Good night to you both.', mark: 'moon' },
          ],
        }),
        eaten: () => ({
          words: 'There. Better? It is mostly turnip, but the turnip was very fresh once.',
          choices: [{ words: 'Now the story.', mark: 'book', does: () => 'tale' }, { words: 'Good night to you both.', mark: 'moon' }],
        }),
        tale: () => ({
          words: tale(),
          choices: [{ words: 'Tell another.', mark: 'book', does: () => 'tale' }, ...(ate ? [] : [{ words: 'I will eat with you.', mark: 'flame', does: () => 'hail' } as const]), { words: 'Good night to you both.', mark: 'moon' }],
        }),
      },
    };
  },
};

export const patrol: Meeting = {
  id: 'patrol', tone: 'calm', rest: 3,
  chance: ({ outlawed, night }) => (outlawed ? 0 : night > 0.5 ? 0.5 : 1),
  begin(s) {
    const look = KIND_FIGURE.royal, what = 'a knight of the crown', arms = { weapon: 'spear', shield: true } as const;
    // they come the player's way
    const { x, z, along } = s.at, back = (playerState.x - x) * along.x + (playerState.z - z) * along.z < 0;
    const f = s.person({ name: 'the sergeant', what, look, arms }), mate = s.person({ name: 'the young knight', what, look, arms }, s.spot(back ? 1.6 : -1.6, 1.4));
    for (const knight of [f, mate]) s.walkOn(knight, WALK, back);
    s.offer(f, 'Talk to the patrol', 'hail');
    let hailed = false, patience = 14;
    const robbed = () => s.since('robbed') <= 3;
    const goodbye = () => { s.leave(f, WALK, back); s.leave(mate, WALK, back); s.end(); };
    return {
      each: () => {
        // (nobody has anything to tell them: on they go)
        if (hailed && !s.talking && (patience -= STEP) <= 0) { goodbye(); return; }
        if (hailed || s.far(f) > 9) return;
        hailed = true;
        s.stand(f); s.stand(mate);
        s.gesture(f, 'anim_r_acknowledge', 1.6);
        s.say(f, `The King's peace on you, ${s.now.rank >= 3 ? s.now.title.toLowerCase() : 'friend'}.`);
      },
      pages: {
        hail: () => ({
          words: robbed() ? 'We hear there was trouble hereabouts. If you saw their faces, now is the time to say so.' : 'All quiet, and it had better stay so. The young one here has never drawn his sword except to cut cheese.',
          choices: [
            { words: robbed() ? 'There were robbers here. They went that way.' : 'Watch the bushes. There are robbers about.', mark: 'warn', does: () => { s.note('patrol'); return 'told'; } },
            { words: 'What do you know of the bands?', mark: 'people', does: () => 'bands' },
            { words: 'God speed you.', mark: 'hand' },
          ],
          leave: goodbye,
        }),
        told: () => ({ words: 'Then we shall walk this stretch again tonight, and tomorrow, and the day after. They like an empty road. They shall not have one.', choices: [{ words: 'I will sleep better for it.', mark: 'shield' }], leave: goodbye }),
        bands: () => {
          const near = s.now.hideouts.find((h) => h.strength > 0 && !h.scouted);
          return {
            words: near ? `There is smoke ${whereIs(near.destination, s.world)} where nobody has a chimney. We are two, and they are more than two. But one who is good with a sword might take a look.` : 'Nothing you do not know already. When the bands sleep, we polish. You could eat off this shield, and he has.',
            choices: [{ words: 'Good to know.', mark: 'hand' }], leave: goodbye,
          };
        },
      },
    };
  },
};
