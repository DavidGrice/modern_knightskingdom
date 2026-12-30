'use client';
// What one is doing with one's shield: the plate one has chosen, where it would lie, and what was just said. The rules are
// game/mosaic/, the plates themselves the store's; what can be taken back: useSteps.ts.
import { useMemo, useState } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import { bestSpot } from '@/game/mosaic/laying';
import { theThing } from '@/game/mosaic/makings';
import { inHand, levelsOf, lyingOn, type Laid, type Levels } from '@/game/mosaic/mosaic';
import { plateOf, skillsIn, type PlateId } from '@/game/mosaic/plates';
import { readWorn, type Reading } from '@/game/mosaic/read';
import { SHIELDS, type Shield, type ShieldId } from '@/game/mosaic/shields';
import type { SkillId } from '@/game/types';
import { audio } from '@/lib/audio';
import { canTurn, landingOn, type Held, type Landing } from './holding';
import { now, type Steps } from './useSteps';
import { fieldWords, gaveWay, plateWords } from './words';

const GREETING = {
  waiting: 'Choose a plate from your hand, then the spot on your shield where it should lie.',
  empty: 'Every plate you have lies on your shield. Press one to move it, or gain a level for the next.',
  first: 'You have no plates yet. Every level in a skill brings you one: chop a tree, or whatever else you like to do.',
  bare: 'Your shield is bare, so your talents sleep. Lay your plates on it, or have them laid for you.',
};

/** what an act that lays whatever fits has left in the hand */
function leftWords(): string {
  const { mosaic, xp } = useGameStore.getState(), left = inHand(mosaic, levelsOf(xp)).length;
  return left ? `There is no room for ${left > 1 ? `${left} plates that are` : 'the one that is'} still in your hand.` : 'They all have a place.';
}

export interface Laying {
  levels: Levels;
  shield: Shield;
  laid: Laid;
  hand: readonly PlateId[];
  reading: Reading;
  /** the plate one has chosen, from the hand or from the shield */
  held: Held | null;
  /** where it would lie */
  over: Landing | null;
  /** the last thing that was said about all this */
  said: string;
  /** the skill one looks at */
  skill: SkillId;
  canUndo: boolean;
  look: (skill: SkillId) => void;
  say: (words: string) => void;
  /** chooses a plate, turned as it lies; null lets go of it */
  hold: (id: PlateId | null, turn?: number) => void;
  aim: (over: Landing | null) => void;
  turn: () => void;
  /** lays the plate that one holds */
  lay: (at: Landing | null) => void;
  /** shows the best spot for the plate that one holds */
  findPlace: () => void;
  takeOff: (id: PlateId) => void;
  layRest: () => void;
  layAnew: () => void;
  takeAllOff: () => void;
  undo: () => void;
  wear: (id: ShieldId) => void;
  make: (id: ShieldId) => void;
}

export function useLaying(steps: Steps): Laying {
  const mosaic = useGameStore((s) => s.mosaic), xp = useGameStore((s) => s.xp), store = useGameStore.getState;
  const levels = useMemo(() => levelsOf(xp), [xp]);
  const { laid, hand, reading } = useMemo(() => ({ laid: lyingOn(mosaic, levels), hand: inHand(mosaic, levels), reading: readWorn(mosaic, levels) }), [mosaic, levels]);
  const [held, setHeld] = useState<Held | null>(null), [over, setOver] = useState<Landing | null>(null);
  const greeting = () => (!hand.length ? (Object.keys(laid).length ? GREETING.empty : GREETING.first) : Object.keys(laid).length ? GREETING.waiting : GREETING.bare);
  const [said, say] = useState(greeting), [skill, look] = useState<SkillId>(() => {
    const plate = hand[0] ?? Object.keys(laid)[0];
    return plate ? skillsIn(plateOf(plate)!.of)[0] : 'woodcutting';
  });
  const [seed, setSeed] = useState(1); // (one of many ways to lay a shield anew)

  const letGo = () => { setHeld(null); setOver(null); };
  const hold = (id: PlateId | null, turn = 0) => {
    setHeld(id === null ? null : { id, turn });
    setOver(null);
    const of = id && skillsIn(plateOf(id)!.of);
    if (of && of.length < 3) look(of[0]);
    say(id ? `${plateWords(id)} ${Object.hasOwn(laid, id) ? 'Press where it should lie instead.' : 'Press the spot where it should lie.'}` : greeting());
  };

  /** does something with the shield and says what has come of it; false if nothing has */
  const change = (act: () => void, words: Parameters<Steps['change']>[1]): boolean => {
    const told = steps.change(act, words);
    letGo();
    if (told !== null) say(told);
    return told !== null;
  };

  const lay = (at: Landing | null) => {
    if (!held || !at) return;
    if (!at.gone) {
      say('It would stick out over the rim there. Turn it, or try another spot.');
      audio.play('brick_collide', .4);
      return;
    }
    const { id } = held, of = skillsIn(plateOf(id)!.of);
    const moved = change(() => store().layPlate(id, at.spot), {
      first: gaveWay(at.gone.length),
      otherwise: () => (of.length > 2 ? 'The emblem joins every field that touches it.' : of.map((one) => fieldWords(one, now().reading.fields[one])).join(' ')),
    });
    if (!moved) say('It lies there already.');
  };

  return {
    levels, laid, hand, reading, said, say, skill, look, hold, lay,
    held, over: held && over, shield: SHIELDS[mosaic.shield], canUndo: steps.canUndo({ pours: false }),
    aim: (next) => setOver((was) => (was && next && was.spot.join() === next.spot.join() ? was : next)),
    turn: () => {
      if (!held) return;
      if (!canTurn(held.id)) { say('An emblem always stands upright.'); return; }
      const next = { ...held, turn: (held.turn + 1) % 4 };
      setHeld(next);
      if (over) setOver(landingOn(mosaic.shield, laid, next, [over.spot[0], over.spot[1], next.turn]));
    },
    findPlace: () => {
      if (!held) return;
      const best = bestSpot(mosaic, levels, held.id);
      if (!best) { say('This shield is too small for it.'); return; }
      setHeld({ id: held.id, turn: best.spot[2] });
      setOver(best);
      say(best.gone.length ? `It would do most good here, but ${best.gone.length > 1 ? `${best.gone.length} plates` : 'a plate'} would have to give way.` : 'It would do most good here.');
    },
    takeOff: (id) => { change(() => store().takePlates([id]), { otherwise: () => 'The plate is back in your hand.' }); },
    layRest: () => {
      if (!change(store().layHand, { last: leftWords })) say(`${leftWords()} Take something off first, or have the shield laid anew.`);
    },
    layAnew: () => {
      setSeed((n) => n + 1);
      if (!change(() => store().layShieldAnew(seed), { first: 'Your shield is laid anew.' })) say('I tried, but I know no better way to lay it than this one.');
    },
    takeAllOff: () => { change(() => store().takePlates(Object.keys(laid)), { otherwise: () => 'Your shield is bare.' }); },
    undo: () => {
      const told = steps.undo({ pours: false });
      letGo();
      if (told) say(told);
    },
    wear: (id) => {
      change(() => store().wearShield(id), {
        first: `You carry ${theThing(id)} now.`,
        otherwise: () => (Object.keys(lyingOn(now().mosaic, levels)).length ? '' : 'It is bare, and all your plates are in your hand. Your other shields stay as you laid them.'),
      });
    },
    make: (id) => { change(() => store().makeThing(id), { first: `You carry ${theThing(id)} now. It is bare, and all your plates are in your hand.` }); },
  };
}
