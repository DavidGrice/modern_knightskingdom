// What stands on what. A piece put on top of another is saved with the height it stands at: the other's top, as it was then.
// By the time the save is loaded the other may be taller or lower, for its model has been measured anew or it has got another.
// So a save tells how large its pieces were (`SaveGame.sizes`), and a load puts whatever stood on one back on top of it.
import type { PlacedBuilding, Size } from './types';
import { BUILDABLE_BY_ID, crossing, footprintsMeet, heightOf } from './data/buildables';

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
