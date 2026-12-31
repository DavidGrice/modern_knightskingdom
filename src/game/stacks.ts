// What stands on what. A piece put on top of another is saved with the height it stands at: the other's top, as it was then.
// By the time the save is loaded the other may be taller or lower, for its model has been measured anew or it has got another.
// So a save tells how large its pieces were (`SaveGame.sizes`), and a load puts whatever stood on one back on top of it.
//
// And when a piece goes, what stood on it alone comes down with it (`settled`), to rest on whatever is below.
import type { PlacedBuilding, Size } from './types';
import { BUILDABLE_BY_ID, crossing, footprintsMeet, heightOf, sizeFor } from './data/buildables';
import { buildingBase } from './repair';

/** how large each type of these pieces is, as the game has it now */
export function sizesOf(pieces: readonly { type: string }[]): Record<string, Size> {
  return Object.fromEntries(pieces.flatMap(({ type }) => (BUILDABLE_BY_ID[type] ? [[type, BUILDABLE_BY_ID[type].size]] : [])));
}

/** how far apart two heights may be and still be the same (metres) */
const SAME = 0.005;

/** `pieces`, whose types were as large as `were` says, each that stood on another on top of it as it is now, and all that stands
 *  on that one with it. What stood on the ground stays there; so does what hung free, over something that has been taken away. */
export function restacked(pieces: PlacedBuilding[], were: Readonly<Record<string, Size>>): PlacedBuilding[] {
  if (!pieces.some(({ type }) => were[type] && Math.abs(were[type][1] - heightOf(type)) > SAME)) return pieces;
  const sizeWas = (type: string): Size => were[type] ?? BUILDABLE_BY_ID[type]?.size ?? [1, 1, 1];
  const ground = ({ type, rot }: PlacedBuilding): [number, number] => {
    const [w, , d] = sizeWas(type);
    return rot % 2 === 1 ? [d, w] : [w, d];
  };
  const upwards = [...pieces].sort((a, b) => (a.y ?? 0) - (b.y ?? 0)), now = new Map<PlacedBuilding, number>();
  for (const b of upwards) {
    const y = b.y ?? 0;
    // it went on the tallest of what is under it (evalPlacement), and does again
    let top = -Infinity, rests = false, foot = y;
    for (const [a, stands] of now) {
      const topWas = (a.y ?? 0) + sizeWas(a.type)[1];
      if (topWas > y + SAME || (a.world ?? null) !== (b.world ?? null)) continue;
      if (!BUILDABLE_BY_ID[a.type]?.stackable || !footprintsMeet(a, ground(a), b, ground(b))) continue;
      // (one that was put up on another where the two only cross stands beside it now, on the same ground)
      if (crossing(a, b)) {
        if (topWas > y - SAME) foot = Math.min(foot, stands);
        continue;
      }
      rests ||= topWas > y - SAME;
      top = Math.max(top, stands + heightOf(a.type));
    }
    now.set(b, rests ? top : foot);
  }
  return pieces.map((b) => (now.get(b) === (b.y ?? 0) ? b : { ...b, y: now.get(b)! }));
}

/** `pieces` as they stand once those `gone` are away. Whatever stood on one of these, and on nothing else that is still there,
 *  comes down to rest on the tallest thing under it, or on the ground, and all that stood on that one comes down with it. A
 *  site and a ruin hold what stands on them as a finished piece does. Nothing else moves: what hung free before stays where it
 *  hangs. `ground` tells how high the ground is under a piece that stood on something whose foot was at `foot`; `hp` is the
 *  store's buildingHp. The very list where nothing comes down. */
export function settled(
  pieces: PlacedBuilding[], gone: readonly PlacedBuilding[], ground: (b: PlacedBuilding, foot: number) => number, hp: Readonly<Record<string, number>> = {},
): PlacedBuilding[] {
  // (a wall that is battered takes up as much as it did whole, for it will be whole again)
  const typeOf = (b: PlacedBuilding) => buildingBase(b, hp[b.id]);
  const footOf = (b: PlacedBuilding) => b.y ?? 0, topOf = (b: PlacedBuilding) => footOf(b) + heightOf(typeOf(b));
  const under = (a: PlacedBuilding, b: PlacedBuilding) => (a.world ?? null) === (b.world ?? null)
    && footprintsMeet(a, sizeFor(typeOf(a), a.rot), b, sizeFor(typeOf(b), b.rot));
  const stoodOn = (b: PlacedBuilding, a: PlacedBuilding) => Math.abs(topOf(a) - footOf(b)) <= SAME && under(a, b);

  const fell = new Map<PlacedBuilding, PlacedBuilding>();
  // the lowest first, so that whatever a piece may come to rest on has come down before it
  for (const b of [...pieces].sort((a, c) => footOf(a) - footOf(c))) {
    const lost = [...gone.filter((a) => stoodOn(b, a)), ...[...fell].flatMap(([a, now]) => (stoodOn(b, a) ? now : []))];
    if (!lost.length) continue;
    const others = pieces.filter((a) => a !== b && footOf(a) < footOf(b) - SAME && under(a, b));
    if (others.some((a) => !fell.has(a) && topOf(a) >= footOf(b) - SAME)) continue; // something else holds it
    const floor = Math.min(footOf(b), ground(b, Math.min(...lost.map(footOf))));
    // (it may stand up on one that it would only cross if it were laid now; coming down, it comes down through that)
    const y = Math.max(floor, ...others.filter((a) => !crossing(a, b)).map((a) => topOf(fell.get(a) ?? a)));
    if (footOf(b) - y > SAME) fell.set(b, { ...b, y });
  }
  return fell.size ? pieces.map((b) => fell.get(b) ?? b) : pieces;
}

/** the pieces that stand lower in `are` than in `were`, by id, and how high each stood */
export function heightsLost(were: readonly PlacedBuilding[], are: readonly PlacedBuilding[]): Record<string, number> {
  const now = new Map(are.map((b) => [b.id, b]));
  return Object.fromEntries(were.flatMap((b) => ((now.get(b.id)?.y ?? b.y ?? 0) < (b.y ?? 0) ? [[b.id, b.y!]] : [])));
}

/** a piece that was carried, back where it was picked up, and back on it what came down meanwhile (heightsLost) */
export const putBack = (pieces: readonly PlacedBuilding[], carried: PlacedBuilding, stoodAt: Readonly<Record<string, number>>): PlacedBuilding[] => (
  [...pieces.map((b) => (b.id in stoodAt ? { ...b, y: stoodAt[b.id] } : b)), carried]
);
