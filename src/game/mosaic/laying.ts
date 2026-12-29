// Laying plates on the shield one wears: by hand, one where it does most good, all of them at once, or the whole shield anew.
// Nothing here changes what it is given; each answers with the mosaic as it is then.
import { hashId, mulberry32 } from '@/lib/rng';
import { ALL_SKILLS, BIT, SKILL_IDS, plateOf, skillsIn, type PlateId } from './plates';
import { boardOf, inHand, lyingOn, platesOf, stonesAt, type Laid, type Levels, type Mosaic, type Spot } from './mosaic';
import { FIELD, readShield, type Reading } from './read';
import { BESIDE, ROW, SHIELDS, placeAt, type Shield, type ShieldId } from './shields';

const spotAt = (place: number, turn: number): Spot => [place % ROW, place >> 4, turn];

/** whether a plate would lie wholly on the shield there. (A place is one number: one too far left reads as one of the row above.) */
const onShield = (shield: Shield, id: PlateId, [x, y, turn]: Spot): boolean => (
  plateOf(id)?.turns[turn].every((stone) => x + stone.x >= 0 && x + stone.x < ROW && shield.has[placeAt(x + stone.x, y + stone.y)]) ?? false
);

/** which plates would have to give way for one laid there; null if it would stick out over the rim */
export function givesWay(shield: ShieldId, laid: Laid, id: PlateId, spot: Spot): PlateId[] | null {
  if (!onShield(SHIELDS[shield], id, spot)) return null;
  const board = boardOf(laid);
  return [...new Set(stonesAt(id, spot)!.flatMap(({ place }) => board[place]?.plate ?? []))].filter((other) => other !== id);
}

/** the plates of `laid` but these */
const without = (laid: Laid, ids: readonly PlateId[]): Laid => Object.fromEntries(Object.entries(laid).filter(([id]) => !ids.includes(id)));

/** The shield one wears, with these plates lying on it as well. What lay in their places gives way, also a plate one does
 *  not have at the moment and that kept its place there. */
function withLaid(m: Mosaic, plates: Laid): Mosaic {
  let laid = without(m.laid[m.shield] ?? {}, Object.keys(plates));
  for (const [id, spot] of Object.entries(plates)) laid = without(laid, givesWay(m.shield, laid, id, spot) ?? []);
  return { ...m, laid: { ...m.laid, [m.shield]: { ...laid, ...plates } } };
}

/** `next`, or `m` itself where every plate of the shield lies as it did */
function moved(m: Mosaic, next: Mosaic): Mosaic {
  const was = m.laid[m.shield] ?? {}, now = next.laid[m.shield] ?? {}, ids = Object.keys(now);
  return ids.length === Object.keys(was).length && ids.every((id) => was[id]?.join() === now[id].join()) ? m : next;
}

/** Lays a plate on the shield one wears, or moves it there; what lies in the way goes back into the hand. Nothing changes if
 *  one does not have the plate, or if it would stick out. */
export function lay(m: Mosaic, levels: Levels, id: PlateId, spot: Spot): Mosaic {
  if (!platesOf(m, levels).includes(id) || !onShield(SHIELDS[m.shield], id, spot)) return m;
  return moved(m, withLaid(m, { [id]: spot }));
}

/** back into the hand */
export function takeBack(m: Mosaic, ids: readonly PlateId[]): Mosaic {
  const laid = m.laid[m.shield] ?? {};
  return ids.some((id) => Object.hasOwn(laid, id)) ? { ...m, laid: { ...m.laid, [m.shield]: without(laid, ids) } } : m;
}

/** How good a shield is, for whatever lays one by itself: talents first, then patterns, then how near the next talent is. */
const worthOf = ({ fields, patterns }: Reading): number => patterns.length * 7 + SKILL_IDS.reduce((sum, skill) => {
  const { awake, open, counts } = fields[skill];
  return sum + awake * 10 + Math.min(counts, FIELD[Math.min(3, open)]) * 0.5;
}, 0);

/** Where a plate does most good on the shield one wears: a free place if there is any, else one where others give way.
 *  Null if it fits nowhere. */
export function bestSpot(m: Mosaic, levels: Levels, id: PlateId): { spot: Spot; gone: PlateId[] } | null {
  const laid = lyingOn(m, levels), emblem = plateOf(id)?.kind === 'emblem';
  const found = SHIELDS[m.shield].places.flatMap((place) => (emblem ? [0] : [0, 1, 2, 3]).flatMap((turn) => {
    const spot = spotAt(place, turn), gone = givesWay(m.shield, laid, id, spot);
    return gone ? [{ spot, gone }] : [];
  }));
  const free = found.filter(({ gone }) => !gone.length);
  let best: { spot: Spot; gone: PlateId[]; worth: number } | null = null;
  for (const it of free.length ? free : found) {
    const worth = worthOf(readShield(m.shield, { ...without(laid, it.gone), [id]: it.spot }, levels))
      - it.gone.reduce((sum, other) => sum + (plateOf(other)?.kind === 'emblem' ? 100 : 0.1), 0);
    if (!best || worth > best.worth) best = { ...it, worth };
  }
  return best && { spot: best.spot, gone: best.gone };
}

/** lays plates one after the other, each where it lies best: beside its own color, then snugly; an emblem in the midst of as
 *  many colors as it can, near the heart */
function inTurn(shield: Shield, lying: Laid, order: readonly PlateId[]): Laid {
  const laid: Record<PlateId, Spot> = { ...lying }, board = [...boardOf(laid)];
  const heart = [(shield.wide - 1) / 2, (shield.high - 1) / 2 - 0.5];
  for (const id of order) {
    const plate = plateOf(id)!, emblem = plate.kind === 'emblem';
    let best: { spot: Spot; worth: number } | null = null;
    for (let turn = 0; turn < (emblem ? 1 : 4); turn++) {
      for (const at of shield.places) {
        const spot = spotAt(at, turn), stones = stonesAt(id, spot)!;
        if (stones.some(({ place }) => !shield.has[place] || board[place])) continue;
        let worth = 0, touched = 0;
        for (const { place, stone } of stones) {
          if (emblem) worth -= Math.hypot(place % ROW - heart[0], (place >> 4) - heart[1]) * 0.35;
          for (const step of BESIDE) {
            const other = board[place + step];
            if (!shield.has[place + step]) worth += emblem ? 0 : 0.8;
            else if (!other) continue;
            else if (emblem) touched |= other.of;
            else worth += other.of === ALL_SKILLS ? 2.5 : other.of & stone.of ? 4 : 1;
          }
        }
        worth += skillsIn(touched).length * 3;
        if (!best || worth > best.worth) best = { spot, worth };
      }
    }
    if (!best) continue;
    laid[id] = best.spot;
    for (const { place, stone } of stonesAt(id, best.spot)!) board[place] = stone;
  }
  return laid;
}

/** Lays what is in the hand by itself. What lies already stays where it is. It tries several orders and keeps the best. */
export function layForMe(m: Mosaic, levels: Levels, tries = 36): Mosaic {
  const hand = inHand(m, levels), before = lyingOn(m, levels);
  if (!hand.length) return m;
  const dice = mulberry32(hashId(hand.join()));
  let best: { laid: Laid; worth: number } | null = null;
  for (let n = 0; n < tries; n++) {
    const skills = SKILL_IDS.map((id) => ({ id, at: dice() })).sort((a, b) => a.at - b.at).map(({ id }) => id);
    const loose = n % 2 ? 0 : 7; // (every other time the skills are mixed with each other)
    const ranks = new Map(hand.map((id) => {
      const plate = plateOf(id)!;
      return [id, plate.kind === 'emblem' ? (n % 3 ? -1 : 99) : skills.findIndex((skill) => plate.of & BIT[skill]) + dice() * loose];
    }));
    const size = (id: PlateId) => plateOf(id)!.turns[0].length;
    const laid = inTurn(SHIELDS[m.shield], before, [...hand].sort((a, b) => ranks.get(a)! - ranks.get(b)! || size(b) - size(a)));
    const worth = worthOf(readShield(m.shield, laid, levels));
    if (!best || worth > best.worth) best = { laid, worth };
  }
  return moved(m, withLaid(m, Object.fromEntries(Object.entries(best!.laid).filter(([id]) => !Object.hasOwn(before, id)))));
}

/** Takes plates off and lays others, over and over, and keeps what is worth more; at first it also takes a loss now and then,
 *  so that it finds a way out of a shield that is only nearly good (simulated annealing). It never ends worse than it began,
 *  and stops once `enough`. */
export function anneal(
  shield: Shield, plates: readonly PlateId[], from: Laid, weigh: (laid: Laid) => number, { steps, seed, enough = Infinity }: { steps: number; seed: number; enough?: number },
): Laid {
  const dice = mulberry32(seed), any = <T>(list: readonly T[]): T => list[Math.floor(dice() * list.length)];
  let laid = from, worth = weigh(from), best = { laid, worth };
  if (!plates.length) return from;
  for (let n = 0; n < steps && best.worth < enough; n++) {
    const heat = 9 * (1 - n / steps) ** 2 + 0.05;
    const id = any(plates), spot = spotAt(any(shield.places), plateOf(id)!.kind === 'emblem' ? 0 : Math.floor(dice() * 4));
    const off = dice() < 0.25 ? any(Object.keys(laid)) : undefined;
    if (!onShield(shield, id, spot)) continue;
    const next: Record<PlateId, Spot> = { ...laid };
    delete next[id];
    if (off) delete next[off];
    const board = boardOf(next), corner = placeAt(spot[0], spot[1]);
    let pushed = 0;
    for (const stone of plateOf(id)!.turns[spot[2]]) {
      const under = board[corner + placeAt(stone.x, stone.y)];
      if (!under || !next[under.plate]) continue;
      delete next[under.plate];
      pushed++;
    }
    if (pushed > 2) continue;
    next[id] = spot;
    const then = weigh(next);
    if (then < worth && dice() >= Math.exp((then - worth) / heat)) continue;
    laid = next;
    worth = then;
    if (worth > best.worth) best = { laid, worth };
  }
  return best.laid;
}

/** Lays the whole shield anew, beginning from what lies, and fills what is left of it wherever that does no harm. No talent
 *  that is awake falls asleep by it, whatever else there would be to gain. The same seed lays the same shield. */
export function layAnew(m: Mosaic, levels: Levels, seed = 1, steps = 6000): Mosaic {
  const from = layForMe(m, levels), { fields: were } = readShield(m.shield, lyingOn(m, levels), levels);
  const weigh = (laid: Laid) => {
    const reading = readShield(m.shield, laid, levels);
    return worthOf(reading) - SKILL_IDS.reduce((lost, skill) => lost + Math.max(0, were[skill].awake - reading.fields[skill].awake), 0) * 1000;
  };
  const laid = anneal(SHIELDS[m.shield], platesOf(m, levels), lyingOn(from, levels), weigh, { steps, seed });
  const anew = withLaid(takeBack(from, platesOf(m, levels)), laid), full = layForMe(anew, levels);
  return moved(m, weigh(lyingOn(full, levels)) >= weigh(laid) ? full : anew);
}
