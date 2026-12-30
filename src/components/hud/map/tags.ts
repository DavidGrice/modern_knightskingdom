// Where the names stand on the large map: each as near to what it names as it can, without lying on another one or on a pin. What
// comes first in the list has its place first, and what finds none is left out: there is more room as soon as one looks from nearer.

export interface Tag {
  readonly id: string;
  /** where what it names is, and how large the name is (pixels of the page) */
  readonly left: number;
  readonly top: number;
  readonly wide: number;
  readonly high: number;
  /** it names a stretch of land, and stands in the midst of that. Any other stands beside its place, which may have a pin. */
  readonly on?: boolean;
}
/** where the middle of a name is, and which of its ways of standing that is */
export interface Stood { readonly left: number; readonly top: number; readonly way: number }

/** the ways a name can stand, the best first: so many times its own breadth and height from its place, and so many times the pin's */
const WAYS = {
  on: [[0, 0, 0, 0], [0, -1, 0, 0], [0, 1, 0, 0]],
  beside: [[0, 0.5, 0, 1], [0, -0.5, 0, -1], [0.5, 0, 1, 0], [-0.5, 0, -1, 0]],
} as const;
/** so far they keep apart, sideways and up and down (pixels) */
const APART = [5, 1] as const;

interface Room { left: number; top: number; wide: number; high: number }
const meet = (a: Room, b: Room): boolean => Math.abs(a.left - b.left) * 2 < a.wide + b.wide && Math.abs(a.top - b.top) * 2 < a.high + b.high;

/** `pins`: where they are; `pin`: how far one reaches from its middle (pixels). `before`: how the names stood last. One stays as it
 *  was while it can, or it would jump about with everybody who walks past it. */
export function stand(tags: readonly Tag[], pins: readonly { left: number; top: number }[], pin: number, before?: ReadonlyMap<string, Stood>): Map<string, Stood> {
  const taken: Room[] = pins.map(({ left, top }) => ({ left, top, wide: pin * 1.5, high: pin * 1.5 })), stood = new Map<string, Stood>();
  for (const { id, left, top, wide, high, on } of tags) {
    const all = on ? WAYS.on : WAYS.beside, was = before?.get(id)?.way ?? 0;
    for (const way of [was, ...all.keys()]) {
      const [across, down, pinAcross, pinDown] = all[way];
      const room = { left: left + across * wide + pinAcross * pin, top: top + down * high + pinDown * pin, wide: wide + APART[0], high: high + APART[1] };
      if (taken.some((other) => meet(room, other))) continue;
      taken.push(room);
      stood.set(id, { left: room.left, top: room.top, way });
      break;
    }
  }
  return stood;
}
