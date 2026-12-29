// Those who are on the road for the sake of what they carry: a peddler and his odd wares, a carter with a broken pole, and a
// strongbox that somebody has lost.
import { buyQuote, haggleOf } from '../../data/pricing';
import { useGameStore } from '../../store/gameStore';
import type { ItemId } from '../../types';
import type { MarkName } from '@/lib/marks';
import { pronouns, somebody } from '../people';
import { RUN, WALK, type Scene } from '../scene';
import { away, unseen } from '../spots';
import type { Choice, Goods, Meeting } from '../types';
import { bearing } from '../ways';

interface Ware { item: ItemId; qty: number; price: number; called: string; mark: MarkName }
/** what the merchant never has, or not so cheap */
const WARES: readonly Ware[] = [
  { item: 'potion_heal', qty: 1, price: 9, called: 'a Healing Draught', mark: 'herb' },
  { item: 'potion_stamina', qty: 1, price: 9, called: 'a Stamina Draught', mark: 'herb' },
  { item: 'potion_nightvision', qty: 1, price: 12, called: 'a Night-Vision Brew', mark: 'moon' },
  { item: 'herb', qty: 3, price: 7, called: 'three bunches of herbs', mark: 'herb' },
  { item: 'arrow', qty: 10, price: 9, called: 'ten arrows', mark: 'longbow' },
  { item: 'bolt', qty: 8, price: 10, called: 'eight bolts', mark: 'crossbow' },
  { item: 'blossom_tart', qty: 1, price: 16, called: 'a Blossom Tart, only a little squashed', mark: 'bread' },
  { item: 'dye_madder', qty: 1, price: 34, called: 'a pot of madder dye', mark: 'palette' },
  { item: 'dye_woad', qty: 1, price: 34, called: 'a pot of woad dye', mark: 'palette' },
  { item: 'iron_bar', qty: 2, price: 24, called: 'two iron bars', mark: 'iron' },
];

export const peddler: Meeting = {
  id: 'peddler', tone: 'calm', rest: 2, level: true,
  chance: ({ night, rain }) => (night > 0.5 ? 0 : rain > 0.5 ? 0.4 : 1.2),
  begin(s) {
    const who = somebody(s.rnd, 'bright', false);
    s.thing([{ what: 'crate', x: -0.8, z: -0.1, yaw: 0.2 }, { what: 'barrel', x: 0.4, z: -0.3 }, { what: 'crate', x: 1.3, z: 0.1, yaw: 1.1 }], s.spot(0, 1.7));
    const f = s.person({ name: who.name, what: 'a peddler', look: who.look }, s.at);
    s.offer(f, 'See what the peddler has', 'wares');
    const left = [...WARES], stock: Ware[] = [];
    while (stock.length < 3) stock.push(...left.splice(Math.floor(s.rnd() * left.length), 1));
    let called = false, sold = 0;
    const price = (w: Ware) => buyQuote(w, 0, haggleOf(useGameStore.getState()));
    const buy = (w: Ware): Choice => ({
      words: `Buy ${w.called} for ${price(w)} gold.`, mark: w.mark,
      does: () => {
        const cost = price(w);
        if (!s.has({ gold: cost })) return 'short';
        s.take({ gold: cost });
        s.give({ [w.item]: w.qty });
        stock.splice(stock.indexOf(w), 1);
        sold++;
        return stock.length ? 'more' : 'empty';
      },
    });
    const pack = () => {
      if (s.far(f) < 15) { s.gesture(f, 'anim_r_regalwave', 2); s.say(f, sold ? 'A pleasure! Tell nobody what you paid!' : 'Looking is free! It is the only thing here that is!'); }
      s.end();
    };
    return {
      each: () => {
        if (s.now.night > 0.5 && !s.talking) { pack(); return; }
        if (called || s.far(f) > 15) return;
        called = true;
        s.gesture(f, 'anim_r_regalwave', 2);
        s.say(f, 'Wares! Fresh from somewhere! Ask me no more than that!');
      },
      pages: {
        wares: () => ({ words: 'Come closer, it is all honest goods, and most of it is even mine. Three things today. Tomorrow I am in another valley, and so are they.', choices: stock.map(buy), leave: pack }),
        more: () => ({ words: `An excellent choice. ${stock.length > 1 ? 'The other two are' : 'The other one is'} excellent too, if I may say so, and I may, because I am the one who is selling.`, choices: stock.map(buy), leave: pack }),
        short: () => ({ words: 'That is a little less than the price, friend. I count it as a compliment to my wares.', choices: stock.map(buy), leave: pack }),
        empty: () => ({ words: 'Sold out! In all my years! What am I to do with the rest of the day? I shall have to be idle, like a lord.', choices: [{ words: 'Enjoy it.', mark: 'sun' }], leave: pack }),
      },
    };
  },
};

/** what it takes to mend a pole: either of these */
export const POLE = { planks: { plank: 2 }, logs: { wood: 4 } } as const;
/** the two ways there are to mend one, for whoever has what it takes; `give`: who gets it */
export const mendings = (s: Scene, mended: () => string | undefined, give: (goods: Goods) => void = (goods) => s.take(goods)): Choice[] => [
  ...(s.has(POLE.planks) ? [{ words: 'Mend it with two planks.', mark: 'hammer', does: () => { give(POLE.planks); return mended(); } } as const] : []),
  ...(s.has(POLE.logs) ? [{ words: 'Cut a new pole out of four logs.', mark: 'wood', does: () => { give(POLE.logs); return mended(); } } as const] : []),
];

export const carter: Meeting = {
  id: 'carter', tone: 'calm', rest: 4, level: true,
  chance: ({ night }) => (night > 0.6 ? 0.4 : 1),
  begin(s) {
    const who = somebody(s.rnd), p = pronouns(who), f = s.person({ name: who.name, what: 'a carter, going nowhere', look: who.look });
    s.team(f);
    s.stand(f, { clip: 'anim_r_search' });
    s.offer(f, 'Talk to the carter', 'ask');
    const mended = () => { s.gesture(f, 'anim_c_pleased', 2.4); return 'mended'; };
    let gone = false;
    // (what was learned of it comes last: it may be what makes a knight of the player, there and then, and that shuts the window)
    const drive = () => { if (gone) return; gone = true; s.leave(f, WALK); s.end(); useGameStore.getState().addXp('building', 12); };
    let called = false;
    return {
      each: () => {
        if (called || s.far(f) > 18) return;
        called = true;
        s.gesture(f, 'anim_r_regalwave', 2);
        s.say(f, 'You there! Do you know anything about wood?');
      },
      pages: {
        ask: () => {
          const ways = mendings(s, mended);
          return {
            words: `The pole broke in two on that stone, and the horses think it is a holiday. ${ways.length ? 'If you could lend a hand, I would not let you go away poorer.' : 'With two planks or four logs it would be the work of a minute. I have salt, eighty pounds of it, and not one piece of wood.'}`,
            choices: [...ways, { words: ways.length ? 'I have no time.' : 'I will see what I can find.', mark: ways.length ? 'close' : 'boot' }],
          };
        },
        mended: () => ({
          words: 'As good as new. Better, the old one always creaked. Here, take this. And if you hear somebody singing to two horses, that is me, and I am happy.',
          choices: [
            { words: 'Thank you. Drive with care.', mark: 'coin', does: () => { s.give({ gold: 26 }); s.tell(`${who.name} pays you 26 gold.`, true, 'coin'); drive(); } },
            { words: `Let ${p.them} keep the money.`, mark: 'hand', does: () => { s.note('kind'); s.say(f, 'Then I will tell them about you in every town that eats salt!'); drive(); } },
          ],
          leave: drive,
        }),
      },
    };
  },
};

export const strongbox: Meeting = {
  id: 'strongbox', tone: 'calm', rest: 6, level: true,
  chance: () => 0.8,
  begin(s) {
    const inside = 28 + Math.floor(s.rnd() * 25), who = somebody(s.rnd, 'plain', true);
    const chest = s.thing([{ what: 'chest', x: 0, z: 0, yaw: 0.5 }], s.spot(0, 2.4));
    // its owner is a little further along the road, one way or the other, looking for it in every bush
    const further = [20, -20, 12, -12].map((far) => s.spot(far, -0.5)).filter((at) => away(at, chest) >= 10);
    const f = s.person({ name: who.name, what: 'looking for something', look: who.look }, further.find((at) => unseen(s.world, at)) ?? further[0] ?? s.spot(20, -0.5));
    s.stand(f, { clip: 'anim_r_search', heedless: true });
    let has: 'chest' | 'player' = 'chest', told = false, seen = false;
    const offer = () => { chest.offers = has === 'chest' ? { label: 'Look into the chest', take: () => s.open(null, 'found') } : undefined; };
    offer();
    s.offer(f, `Talk to ${who.name}`, 'search');
    const parted = () => { s.leave(f); s.end(); };
    return {
      each: () => {
        if (s.far(chest) < 6) seen = true;
        if (told || s.far(f) > 9) return;
        told = true;
        s.say(f, 'It must be here. It cannot have walked away.');
      },
      pages: {
        found: () => ({
          words: `A strongbox, with a wheel's mark on its lid: it has fallen off a cart. The lock is sprung. There are ${inside} gold in it, and a slip of paper: "${who.name}. For the roof, before winter."`,
          choices: [
            { words: `Take the ${inside} gold.`, mark: 'coin', does: () => { has = 'player'; s.give({ gold: inside }); s.clear(chest); s.tell(`You take ${inside} gold.`, false, 'coin'); } },
            { words: `Look for ${who.name}.`, mark: 'people', does: () => { s.tell(`Somebody is searching the roadside to the ${bearing(chest, f)}.`, false, 'people'); } },
            { words: 'Leave it where it is.', mark: 'close' },
          ],
        }),
        search: () => ({
          words: 'You have not seen a strongbox, have you? So wide, so high. It fell off somewhere between here and the end of my patience. It is two years of savings, and I have a hole in the roof I can put my head through.',
          choices: [
            ...(has === 'chest' && seen ? [{ words: 'It is lying just back there.', mark: 'pin', does: () => 'shown' } as const] : []),
            ...(has === 'player' && s.has({ gold: inside }) ? [{ words: 'I have it. Here is your money.', mark: 'key', does: () => { s.take({ gold: inside }); return 'returned'; } } as const] : []),
            has === 'player' ? { words: 'No. I am sorry.', mark: 'close', does: () => 'lied' } : { words: 'I will keep an eye open.', mark: 'close' },
          ],
        }),
        shown: () => ({
          words: 'Back there? By the road, where I walked past it twice? Then I take back what I said about the horse, the cart, the road and my brother.',
          choices: [{ words: 'Run!', mark: 'boot' }],
          leave: () => {
            s.note('honest');
            f.offers = undefined;
            chest.offers = undefined;
            s.go(f, [chest], RUN, () => { s.clear(chest); s.gesture(f, 'anim_r_congratulate', 2.4); s.say(f, 'It is all here! Every coin! Bless you!'); parted(); });
          },
        }),
        returned: () => ({
          words: 'All of it? Every coin? I had been standing here and thinking very badly of people. Take five of them, please, and take back what I said about you before I knew you.',
          choices: [{ words: 'Mend the roof first.', mark: 'keep' }, { words: 'Five, then. Thank you.', mark: 'coin', does: () => { s.give({ gold: 5 }); s.note('honest'); parted(); } }],
          leave: () => { s.note('honest'); s.note('kind'); s.gesture(f, 'anim_r_congratulate', 2.2); parted(); },
        }),
        lied: () => ({ words: 'No. Well. I shall go over the whole way once more, then. It is only the third time.', choices: [{ words: 'Good luck.', mark: 'hand' }], leave: () => { s.note('honest', null); parted(); } }),
      },
    };
  },
};
