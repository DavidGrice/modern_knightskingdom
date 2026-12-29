// Those who are after what the player carries. Nobody of them just attacks: a highwayman wants a purse, not a fight, and
// says what he wants. One can pay, talk, run or draw; what is taken can be won back from whoever has it, there and then, or
// a share of it from the bands' camps (game/plunder.ts keeps the count).
import { pickWith } from '@/lib/rng';
import { clamp } from '@/lib/math';
import { capital } from '@/lib/words';
import { captainOf } from '../../captains';
import type { FightWeapon } from '../../combat/fightClips';
import { playerState } from '../../playerState';
import { useGameStore } from '../../store/gameStore';
import { hail } from '../now';
import { outlaw, pronouns, somebody } from '../people';
import { tension } from '../picker';
import { HURRY, RUN, STEP, WALK, type Scene } from '../scene';
import type { Choice, Folk, Live, Meeting, Now, Page } from '../types';
import { lengthOf, whereIs } from '../ways';
import { mendings } from './goods';

/** what robbers ask of a purse: a share of it, but never less nor more than so much */
export const demandOf = (gold: number, share = 0.2, least = 5, most = 60): number => Math.min(gold, clamp(Math.round(gold * share), least, most));

const ARMS: readonly FightWeapon[] = ['sword', 'axe', 'halberd', 'spear'];
export const armed = (s: Scene, weapon: FightWeapon = pickWith(s.rnd, ARMS)) => ({ weapon, shield: false });

/** how many stand behind the one who speaks: none for a beginner, two for somebody of rank with a full purse */
export const companions = ({ rank, gold }: Pick<Now, 'rank' | 'gold'>, roll: number): number => {
  const most = rank === 0 ? 0 : rank < 3 || gold < 60 ? 1 : 2;
  return Math.min(most, Math.floor(roll * (most + 1)));
};

/** a band that nobody has found yet, and that has men to send out */
const hiddenBand = (now: Now) => now.hideouts.find((h) => h.strength > 0 && !h.scouted);

interface Robbery {
  boss: Folk;
  mates: Folk[];
  /** what they ask of so full a purse, and how they say it */
  demand: (gold: number) => number;
  wants: (demand: number) => string;
}

/** The hold-up itself, however it came about: what is said, what each answer does, and what follows. They speak up at
 *  `ask()`, once the player has their hands free. */
function robbery(s: Scene, { boss, mates, demand, wants }: Robbery): Live & { ask: () => void } {
  const all = () => [boss, ...mates].filter((f) => s.folk.has(f)), who = s.now;
  /** one of them speaks for all, or for nobody else */
  const many = mates.length > 0, or = (we: string, i: string) => (many ? we : i);
  // the sum is named when they ask for it, and stays the same
  let named: number | undefined;
  const sum = () => (named ??= demand(s.now.gold));
  let asks = false, patience = Infinity, state: 'asking' | 'paid' | 'gone' | 'fight' = 'asking';
  const fight = (words?: string) => {
    if (state === 'fight') return;
    state = 'fight';
    if (words) s.say(boss, words);
    s.note('robbed');
    s.fight(all(), { strength: 0.9 });
  };
  const go = (words: string) => { state = 'gone'; s.say(boss, words); for (const f of all()) s.leave(f, HURRY); s.end(); };
  const pay = (gold: number) => {
    state = 'paid';
    s.note('robbed');
    s.tell(`You hand over ${s.rob({ gold })} gold.`, false, 'coin');
    s.gesture(boss, 'anim_r_acknowledge', 1.4);
    s.say(boss, pickWith(s.rnd, ['A pleasure doing business. Mind how you go.', 'There. That did not hurt, did it? It hurt me more than you, I should have asked for double.', `You are very kind. If anybody asks, ${or('we were', 'I was')} taller.`]));
    for (const f of all()) s.leave(f, HURRY);
  };
  // what they will listen to, decided once: asking again changes nobody's mind
  const luck = s.rnd(), starving = s.rnd() < 0.5;
  const talks = (): Choice[] => {
    const out: Choice[] = [];
    if (who.road.notes.magpieFriend !== undefined) out.push({ words: 'The Magpie is a friend of mine.', mark: 'star', does: () => { go('The Magpie? You should have said so! I never saw you, and you never saw me.'); } });
    if (who.rank >= 3) out.push({ words: `Do you know whom you are robbing? I am ${who.name}, ${who.title} of this realm.`, mark: 'crown', does: () => { if (luck < 0.45 + 0.13 * (who.rank - 3)) go(`Oh. OH. ${or('Our', 'My')} mistake. Wrong road, wrong day, wrong trade. Safe travels!`); else return 'unmoved'; return undefined; } });
    if (s.has({ bread: 1 })) out.push({ words: 'You look hungry. Take my bread.', mark: 'bread', does: () => { if (!starving) return 'fed'; s.take({ bread: 1 }); return 'eats'; } });
    out.push({ words: `Take ${Math.ceil(sum() / 2)} gold, and we part as friends.`, mark: 'coin', does: () => { if (luck < 0.5) { pay(Math.ceil(sum() / 2)); return undefined; } return 'unmoved'; } });
    return out.slice(0, 3);
  };
  const draw: Choice = { words: 'Draw your weapon.', mark: 'swords', does: () => fight() };
  const hand = (): Choice => ({ words: `Hand over ${sum()} gold.`, mark: 'coin', does: () => pay(sum()) });
  // saying nothing: they wait a little, and then no longer
  const stare = () => { patience = 7; s.say(boss, pickWith(s.rnd, ['Well? Has the cat got your tongue?', 'I am going to count to seven. I can count to seven.', 'Take your time. But not much of it.'])); s.offer(boss, `Answer ${boss.name}`, 'demand'); };
  return {
    ask: () => { asks = true; },
    pages: {
      demand: () => ({ words: wants(sum()), choices: [hand(), { words: 'Let us talk about this.', mark: 'people', does: () => 'talk' }, draw], leave: stare }),
      talk: () => ({ words: 'Talk? I have been told that I am a good listener. I have also been told that I have a very large blade.', choices: talks(), leave: stare }),
      unmoved: () => ({ words: `Nicely said. ${or('We have all', 'I have')} enjoyed it. The money, please.`, choices: [hand(), draw], leave: stare }),
      fed: () => ({ words: `Do ${or('we look like birds', 'I look like a bird')} to you? Gold. Then you may feed whom you like.`, choices: [hand(), draw], leave: stare }),
      eats: () => {
        const band = hiddenBand(s.now);
        return {
          words: `Bread. Real bread. Nobody has... ${or('put that thing away, will you, there is', 'well. There is')} somebody here with manners. ${band ? `Listen. Our people lie up ${whereIs(band.destination, s.world)}. You did not hear it from me.` : 'Go on. Go, before I think better of it.'}`,
          choices: [{ words: `Find ${or('yourselves', 'yourself')} an honest trade.`, mark: 'hand' }],
          leave: () => { if (band) useGameStore.getState().scoutHideout(band.destination, 'informant'); go(or('You never saw us, and we never ate.', 'You never saw me, and I never ate.')); },
        };
      },
    },
    each: () => {
      if (state !== 'asking' || !s.free) return;
      if (asks) {
        asks = false;
        if (sum()) s.open(boss, 'demand');
        else go(`Not one coin? Not ONE? ${or('We get', 'I get')} up at five in the morning for this.`);
        return;
      }
      if (patience === Infinity) return;
      if ((patience -= STEP) <= 0 || s.far(boss) > 11) fight(s.far(boss) > 11 ? 'After that purse!' : 'Seven!');
    },
    struck: () => { if (state === 'asking' || state === 'paid') fight('So that is how it is!'); },
    fallen: () => {
      const gold = s.helpThemselves(sum());
      if (gold) s.tell(or(`The robbers helped themselves to ${gold} gold.`, `${capital(boss.name)} took ${gold} gold while you lay there.`), false, 'coin');
    },
    after: ({ felled }) => {
      if (felled) {
        const band = hiddenBand(s.now);
        if (band && s.rnd() < 0.35) { s.tell(`${or('One of them', capital(boss.name))} had a map, with a camp marked on it.`, true, 'pin'); useGameStore.getState().scoutHideout(band.destination, 'informant'); }
        else s.tell('The road is yours again.', true, 'sword');
      }
      s.end();
    },
  };
}

/** they come out of cover once the player is so near, and speak at this distance (metres) */
const COME_OUT = 19, SPEAKING = 3.1;

export const highwayman: Meeting = {
  id: 'highwayman', tone: 'tense', rest: 1,
  chance: ({ night }) => 1.4 + night * 0.4,
  begin(s) {
    const lead = outlaw(s.rnd), now = s.now;
    const name = lead.woman ? 'the highwaywoman' : 'the highwayman';
    s.thing([{ what: 'bush', x: 0, z: 0 }], s.spot(2, 3.2));
    s.thing([{ what: 'bush', x: 0, z: 0, yaw: 2 }], s.spot(-2, -3.2));
    const boss = s.person({ name, what: 'armed, and in your way', look: lead.look, arms: armed(s) }, s.at);
    const mates = Array.from({ length: companions(now, s.rnd()) }, (_, i) => s.person(
      { name: 'the other one', what: 'says little', look: outlaw(s.rnd).look, arms: armed(s, i ? 'crossbow' : undefined) }, s.spot(i ? -2 : 2, i ? -2.6 : 2.6),
    ));
    // some of them are a band's, and say whose
    const captain = now.hideouts.filter((h) => h.strength > 0).map(captainOf).find((one) => one);
    const live = robbery(s, { boss, mates, demand: demandOf, wants: pickWith(s.rnd, [
      ...(captain ? [(gold: number) => `${captain.called} sends greetings to everybody who comes by here. The greeting costs ${gold} gold.`] : []),
      (gold: number) => `${hail()}! What a fine purse, and what a lonely road. ${gold} gold, if you please, and everybody goes home with all their arms.`,
      (gold: number) => `Stand and deliver! I have always wanted to say that. ${gold} gold. I have wanted to say that, too.`,
      (gold: number) => `This is a toll. The toll is ${gold} gold. No, there is no gate. ${mates.length ? 'We are' : 'I am'} the gate.`,
    ]) });
    let waiting = true;
    return {
      ...live,
      each: () => {
        live.each?.();
        if (!waiting || s.far(boss) > COME_OUT || !s.free) return;
        waiting = false;
        s.gesture(boss, 'anim_r_gesturepullsword', 0.9);
        s.say(boss, ['Not so fast! A word with you!', 'Not so fast! There are two of us, and we have counted you as well!', 'Not so fast! Look to your left. Now look to your right.'][mates.length]);
        s.comeUp(boss, HURRY, SPEAKING, 16, live.ask, () => { s.say(boss, 'Run, then! See if I care!'); for (const f of [boss, ...mates]) s.leave(f); s.end(); });
        for (const m of mates) s.comeUp(m, HURRY, SPEAKING + 1.4, 16, () => {}, () => {});
      },
      struck: () => { waiting = false; live.struck?.(); },
    };
  },
};

export const cutpurse: Meeting = {
  id: 'cutpurse', tone: 'tense', rest: 4,
  chance: ({ gold }) => (gold >= 25 ? 0.8 : 0),
  begin(s) {
    const thief = outlaw(s.rnd), p = pronouns(thief), honest = somebody(s.rnd, 'plain', thief.woman);
    // looks like anybody else
    const f = s.person({ name: 'a stranger', what: 'in a hurry', look: { ...thief.look, bodyDonor: honest.look.bodyDonor, armColor: honest.look.armColor } });
    s.stand(f, { heedless: true, clip: 'anim_r_lookright' });
    let state: 'waiting' | 'coming' | 'ran' = 'waiting';
    const pass = () => { if (state !== 'coming') return; state = 'ran'; s.leave(f); s.end(); };
    const grab = () => {
      if (playerState.riding || !s.free || !s.now.gold) { pass(); return; } // (nor is there anything to be had from an empty purse)
      state = 'ran';
      const gold = s.rob({ gold: demandOf(s.now.gold, 0.15, 4, 40) });
      f.name = 'the cutpurse';
      s.note('robbed');
      s.say(f, 'Oh! Do pardon me, I did not see you there!');
      s.tell(`${gold} gold is gone from your purse! Stop ${p.them}!`, false, 'coin');
      s.fight([f], { strength: 0.6, running: true });
    };
    return {
      pages: {},
      each: () => {
        if (state !== 'waiting' || s.far(f) > 26 || !s.free) return;
        state = 'coming';
        s.comeUp(f, HURRY, 1.25, 30, grab, pass);
      },
      struck: () => { if (state !== 'coming') return; state = 'ran'; s.say(f, 'I have done nothing! Yet!'); s.runOff(f); s.end(); },
      after: ({ felled }) => { if (felled) s.tell('You have your gold back.', true, 'coin'); s.end(); },
    };
  },
};

interface Rescue {
  /** whoever is being robbed, with their hands up */
  held: Folk;
  /** those who are at it: how they look, and what they say to whoever comes by */
  thugs: number;
  busy: string;
  /** what the one who is free then says, and what follows */
  thanks: () => Page;
  /** ...and what they are then, if not what they were */
  freed?: string;
  /** the player walked on */
  leftThem?: () => void;
}

/** Somebody held up by others: what the player does about it, or does not. `more`: pages that their thanks lead to */
export function rescue(s: Scene, { held, thugs: many, busy, thanks, freed = held.what, leftThem }: Rescue, more: Live['pages'] = {}): Live {
  s.stand(held, { heedless: true });
  const thugs = Array.from({ length: many }, (_, i) => {
    const t = s.person({ name: i ? 'the second robber' : 'the robber', what: 'busy', look: outlaw(s.rnd).look, arms: armed(s) }, s.spot(2.4, i ? 1.6 : -0.6), held);
    s.stand(t, { heedless: true });
    s.offer(t, `Talk to ${t.name}`, 'busy');
    return t;
  });
  let on = true, warned = false, cried = false;
  const fight = () => { if (!on) return; on = false; s.fight(thugs, { strength: 0.85 }); };
  const free = () => { on = false; held.held = undefined; held.what = freed; s.stand(held, { clip: 'anim_c_pleased' }); s.offer(held, `Talk to ${held.name}`, 'thanks'); };
  const known = s.now.rank >= 4, one = many === 1;
  const yielding = () => { for (const t of thugs) s.leave(t, RUN); free(); };
  return {
    pages: {
      busy: () => ({
        words: busy,
        choices: [{ words: 'Let go of your prey.', mark: 'shield', does: () => 'last' }, { words: 'I did not see anything.', mark: 'close' }],
        leave: () => { s.say(held, 'You are leaving? You are really leaving?'); leftThem?.(); },
      }),
      last: () => ({
        words: known ? `Hold on. I know that face. I have seen it on a banner. ${one ? 'I was just' : 'Come on, we are'} leaving.` : `And who will make ${one ? 'me' : 'us'}? You, and what army?`,
        leave: known ? yielding : undefined,
        choices: known
          ? [{ words: 'A wise choice.', mark: 'crown' }]
          : [{ words: 'I left the army at home. I brought this.', mark: 'swords', does: fight }, { words: 'Nobody. Carry on.', mark: 'close' }],
      }),
      thanks,
      ...more,
    },
    each: () => {
      if (!on) return;
      const near = s.far(held);
      if (!cried && near < 26) { cried = true; s.say(held, 'Help! Somebody! Anybody!'); }
      if (!warned && near < 12) { warned = true; s.say(thugs[0], 'Keep walking, friend. This is none of your business.'); }
      if (near < 2.8 && s.free) fight();
    },
    struck: fight,
    after: ({ felled }) => { if (felled) s.tell(`${capital(held.name)} is safe.`, true, 'people'); free(); },
  };
}

export const victim: Meeting = {
  id: 'victim', tone: 'tense', rest: 4,
  chance: ({ rank }) => (rank >= 1 ? 1 : 0.4),
  begin(s) {
    const who = somebody(s.rnd), reward = 18 + Math.floor(s.rnd() * 18), thugs = s.now.rank >= 2 ? 2 : 1;
    const held = s.person({ name: who.name, what: 'being robbed', look: who.look, held: 'handsUp' }, s.at, s.spot(3));
    s.thing([{ what: 'crate', x: 0, z: 0, yaw: 0.8 }], s.spot(-0.6, 1.9));
    const part = () => { s.leave(held); s.end(); };
    return rescue(s, {
      held, thugs, freed: 'free again',
      busy: `Can you not see that ${thugs > 1 ? 'we are' : 'I am'} busy? There is a line. You can be robbed when it is your turn.`,
      thanks: () => ({
        words: `You came! Nobody ever comes. I had my eyes shut and was thinking of my mother. I have ${reward} gold in my boot, where they did not look, and it is yours.`,
        choices: [
          { words: `Take the ${reward} gold.`, mark: 'coin', does: () => { s.give({ gold: reward }); s.tell(`${who.name} gives you ${reward} gold.`, true, 'coin'); part(); } },
          { words: 'Keep it, and buy better boots.', mark: 'hand' },
        ],
        leave: () => { s.note('kind'); s.gesture(held, 'anim_r_congratulate', 2); part(); },
      }),
    });
  },
};

export const falseCarter: Meeting = {
  id: 'falseCarter', tone: 'tense', rest: 8, level: true,
  chance: ({ rank }) => (rank >= 1 ? 0.7 : 0),
  begin(s) {
    const who = outlaw(s.rnd), f = s.person({ name: 'the carter', what: 'with a broken pole', look: who.look });
    s.team(f);
    s.stand(f, { clip: 'anim_r_search' });
    s.offer(f, 'Talk to the carter', 'ask');
    s.thing([{ what: 'bush', x: 0, z: 0 }, { what: 'bush', x: 1, z: 0.8, yaw: 1 }], s.spot(-1, 5.2));
    const mate = s.person({ name: 'the one in the bush', what: 'has leaves in the hair', look: outlaw(s.rnd).look, arms: armed(s) }, s.spot(-1, 6.4));
    s.stand(mate, { heedless: true });
    const live = robbery(s, { boss: f, mates: [mate], demand: (gold) => demandOf(gold, 0.25, 8, 80), wants: (gold) => `Do you know what I love about people? They always help. ${gold} gold, and thank you, the pole is quite all right.` });
    let called = false, sprung = false;
    const spring = () => {
      sprung = true;
      f.arms = armed(s, 'sword');
      f.offers = undefined;
      s.stand(f);
      s.say(mate, 'Now?');
      s.comeUp(mate, RUN, SPEAKING, 10, () => {}, () => {});
      live.ask();
    };
    return {
      ...live,
      pages: {
        ...live.pages,
        ask: () => ({
          words: 'The pole is broken, and I am all alone here with my two horses and my bad back. If you would just get down there and look at it for me? Right down. On your knees is best.',
          choices: [
            // (what they are given for the pole is theirs like the gold: on them, and to be won back)
            ...mendings(s, () => 'hm', (goods) => s.rob(goods)).slice(0, 1),
            { words: 'Look at the pole from here first.', mark: 'sun', does: () => 'look' },
            { words: 'I have no time.', mark: 'close' },
          ],
          leave: () => { s.say(f, 'No time, no time. What has become of kindness?'); },
        }),
        hm: () => ({ words: 'You really brought... that is very decent of you. Now I almost feel bad about it.', choices: [{ words: 'About what?', mark: 'warn' }], leave: spring }),
        look: () => ({
          words: 'You look at the pole. It is as whole as a pole can be. You look at the bush beside the road. The bush looks back.',
          choices: [
            { words: 'Come out of there, all of you.', mark: 'sword', does: () => { sprung = true; f.arms = armed(s, 'sword'); live.struck?.(); } },
            { words: "What a pity. I hear the King's patrol is just behind me.", mark: 'horn', does: () => { sprung = true; s.say(f, 'Patrol? What a coincidence, it is mended! Hup! Hup!'); s.leave(f, HURRY); s.runOff(mate); s.end(); } },
            { words: 'Walk on, quickly.', mark: 'boot' },
          ],
        }),
      },
      each: () => {
        if (!called && s.far(f) < 18) { called = true; s.gesture(f, 'anim_r_regalwave', 2); s.say(f, 'Help! Oh, help a poor honest carter!'); }
        if (sprung) live.each?.();
      },
      struck: () => { if (!sprung) { sprung = true; f.arms = armed(s, 'sword'); } live.struck?.(); },
    };
  },
};

export const deserter: Meeting = {
  id: 'deserter', tone: 'calm', rest: 5,
  chance: (now) => (hiddenBand(now) && now.day >= 1 ? 1.2 : 0),
  begin(s) {
    const who = outlaw(s.rnd), f = s.person({ name: who.name, what: 'keeps looking behind', look: who.look }), price = 15;
    s.stand(f, { clip: 'anim_r_lookright' });
    s.offer(f, `Talk to ${who.name}`, 'ask');
    const band = hiddenBand(s.now), away = () => { s.leave(f, HURRY); s.end(); };
    const told = () => { if (band) useGameStore.getState().scoutHideout(band.destination, 'informant'); s.say(f, 'And if they ask, I was carried off by a dragon!'); away(); };
    const pays = (gold: string): Choice[] => [
      ...(s.has({ gold: price }) ? [{ words: gold, mark: 'coin', does: () => { s.take({ gold: price }); told(); } } as const] : []),
      ...(s.has({ bread: 1 }) ? [{ words: 'Give your bread.', mark: 'bread', does: () => { s.take({ bread: 1 }); told(); } } as const] : []),
    ];
    return {
      pages: {
        ask: () => ({
          words: 'Do not call out, I mean no harm. I was with a band until last night. They said that we would share everything. It turned out that they meant my things. I know where they lie up. A person could be told, for something to eat on the way.',
          choices: [...pays(`Give ${price} gold.`), { words: 'Why should I believe you?', mark: 'people', does: () => 'why' }],
          leave: () => { s.say(f, 'Forget that you saw me. I am trying to do the same.'); away(); },
        }),
        why: () => ({
          words: 'Because nobody would make up such a story and come out of it looking like this. Look at my boots. These are not the boots of a liar. A liar has better boots.',
          choices: [...pays(`Fair enough. Here are ${price} gold.`), { words: 'Go home, and stay out of trouble.', mark: 'hand' }],
          leave: () => { s.say(f, 'Home. Yes. There is an idea.'); away(); },
        }),
      },
    };
  },
};

/** how far one walks with somebody who asks for company: at home, and in the other worlds */
const ALONG = { home: 85, away: 45 };

export const escort: Meeting = {
  id: 'escort', tone: 'calm', rest: 4,
  chance: ({ day, night }) => (day < 1 ? 0 : night > 0.5 ? 0.5 : 0.9),
  begin(s) {
    const who = somebody(s.rnd), p = pronouns(who), pay = 24 + Math.floor(s.rnd() * 12);
    const f = s.person({ name: who.name, what: 'would rather not walk alone', look: who.look });
    s.offer(f, `Talk to ${who.name}`, 'ask');
    // the longer of the two ways from here; and whoever robs people waits by this road only when robbers may come at all
    const [way] = [s.way(), s.way(true)].sort((a, b) => lengthOf([f, ...b]) - lengthOf([f, ...a])), ambush = s.rnd() < Math.min(0.65, tension(s.now));
    const from = { x: f.x, z: f.z }, far = s.world === null ? ALONG.home : ALONG.away;
    let left = way, state: 'asking' | 'walking' | 'waiting' | 'attacked' | 'there' = 'asking', sprung = false, warned = false;
    const walk = () => { state = 'walking'; s.go(f, left, WALK + 0.2, arrive); };
    const wait = () => { if (f.doing.do === 'go') left = [...f.doing.to]; state = 'waiting'; s.stand(f); };
    function arrive() { state = 'there'; s.stand(f, { clip: 'anim_c_pleased' }); s.offer(f, `Talk to ${who.name}`, 'thanks'); s.say(f, 'From here I can see the chimney. We have done it!'); }
    const part = () => { s.leave(f); s.end(); };
    return {
      pages: {
        ask: () => ({
          words: `Forgive me, are you going this way? I have my sister's dowry under this cloak, and I jump at every rabbit. Come along with me for a bit, and there are ${pay} gold in it for you.`,
          choices: [
            { words: 'I will walk with you.', mark: 'shield', does: () => { f.offers = undefined; s.say(f, 'Then let us go. If it is a rabbit again, please do not laugh.'); walk(); } },
            { words: 'Not today.', mark: 'close' },
          ],
          leave: () => { s.say(f, 'Then I will wait for somebody with a bigger sword.'); },
        }),
        thanks: () => ({
          words: sprung ? 'I thought my heart would stop. My sister shall hear every word of it, and in the end there will be ten of them. Here is what I promised, and thank you.' : 'And not one robber! I feel almost foolish. Here is what I promised, and thank you for the company.',
          choices: [{ words: 'A happy wedding to your sister.', mark: 'coin' }],
          leave: () => { s.give({ gold: pay }); s.tell(`${who.name} gives you ${pay} gold.`, true, 'coin'); part(); },
        }),
      },
      each: () => {
        if (state === 'waiting' && s.far(f) < 7) walk();
        if (state !== 'walking') return;
        const gone = Math.hypot(f.x - from.x, f.z - from.z);
        if (gone > far) { arrive(); return; }
        if (s.far(f) > 13) { wait(); if (!warned) s.say(f, 'Not so fast! Or not so slow! Together, please!'); warned = true; return; }
        if (!ambush || sprung || gone < far * 0.4) return;
        const at = s.berthBy([15, 32]);
        if (!at) return;
        sprung = true;
        const thugs = Array.from({ length: s.now.rank >= 2 ? 2 : 1 }, (_, i) => s.person({ name: 'the robber', what: 'after the dowry', look: outlaw(s.rnd).look, arms: armed(s) }, { x: at.x + i, z: at.z + i }));
        wait();
        state = 'attacked';
        f.held = 'handsUp';
        s.say(f, `That is no rabbit!`);
        s.fight(thugs, { strength: 0.85 });
      },
      after: () => { f.held = undefined; s.say(f, `Are they gone? Is ${p.they === 'she' ? 'my hair' : 'my hat'} still on? Then let us go, quickly.`); walk(); },
    };
  },
};
