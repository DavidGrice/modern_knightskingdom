// How the names stand on the large map: each as near to what it names as it can, without lying on another one or on a pin. What comes
// first in the list has its place first, and what finds none is left out: there is more room as soon as one looks from nearer.

export interface Tag {
  readonly id: string;
  /** where the middle of what it names is, and how large the name is (pixels of the page) */
  readonly left: number;
  readonly top: number;
  readonly wide: number;
  readonly high: number;
  /** What it names reaches so far from there, sideways and up and down: the name stands beside that. Left out for a wide stretch of
   *  land, in the midst of which it stands. */
  readonly reach?: readonly [across: number, down: number];
  /** the way it stands in if there is room for it there, if that is not the first */
  readonly first?: number;
}
interface Room { readonly left: number; readonly top: number; readonly wide: number; readonly high: number }

/** the ways a name can stand, the best first: so many times its own breadth and height from its place, and so many times as far as what
 *  it names reaches */
const WAYS = {
  on: [[0, 0, 0, 0], [0, -1, 0, 0], [0, 1, 0, 0]],
  beside: [[0, 0.5, 0, 1], [0, -0.5, 0, -1], [0.5, 0, 1, 0], [-0.5, 0, -1, 0]],
} as const;
/** the way of a name that stands above what it names */
export const ABOVE = 1;
/** so far they keep apart, sideways and up and down (pixels) */
const APART = [5, 1] as const;

/** the room a name takes that stands in this one of its ways, with what it keeps free about it */
export function roomOf({ left, top, wide, high, reach }: Tag, way: number): Room {
  const [across, down, outAcross, outDown] = (reach ? WAYS.beside : WAYS.on)[way], [reachAcross, reachDown] = reach ?? [0, 0];
  return { left: left + across * wide + outAcross * reachAcross, top: top + down * high + outDown * reachDown, wide: wide + APART[0], high: high + APART[1] };
}
const meet = (a: Room, b: Room): boolean => Math.abs(a.left - b.left) * 2 < a.wide + b.wide && Math.abs(a.top - b.top) * 2 < a.high + b.high;

/** Which way each name stands, by its id, if there is one for it. `pins`: where they are; `pin`: how far one reaches from its middle
 *  (pixels). `before`: how they stood last. One stays as it was while it can, or it would jump about with everybody who walks past it. */
export function stand(tags: readonly Tag[], pins: readonly { left: number; top: number }[], pin: number, before?: ReadonlyMap<string, number>): Map<string, number> {
  const taken: Room[] = pins.map(({ left, top }) => ({ left, top, wide: pin * 1.5, high: pin * 1.5 })), stood = new Map<string, number>();
  for (const tag of tags) {
    const was = before?.get(tag.id) ?? tag.first ?? 0, ways = (tag.reach ? WAYS.beside : WAYS.on).keys();
    for (const way of [was, ...ways]) {
      const room = roomOf(tag, way);
      if (taken.some((other) => meet(room, other))) continue;
      taken.push(room);
      stood.set(tag.id, way);
      break;
    }
  }
  return stood;
}
