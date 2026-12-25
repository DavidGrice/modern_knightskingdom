// The liquid metal of the cover, worked out spot by spot: a ring and its drops, which flow into one another where they are
// near, round at the edges and lit by a room that is not there.
import { memoLast } from '@/lib/memo';

/** what of the cover it covers (units, from the middle of the ring) */
export const REACH = { left: -530, top: -400, wide: 960, high: 860 };
const RING = 322, THICK = 46;
/** `[x, y, how large]` */
const DROPS = [
  [0, -322, 34], [302, -164, 58], [350, -28, 20], [336, 160, 72], [230, 300, 40], [150, 390, 22], [-330, 240, 70], [-408, 342, 34],
  [-460, 412, 14], [-302, -204, 62], [-390, -288, 30], [-444, -336, 13], [140, -304, 46], [-140, -308, 26], [-486, 0, 22], [-434, 70, 34],
] as const;
/** from how near two of them run together, and how wide the round edge is */
const FLOW = 58, EDGE = 44;

/** How far a spot is from the metal: less than 0 within it. */
export function distance(x: number, y: number): number {
  const a = Math.atan2(y, x);
  let d = Math.abs(Math.sqrt(x * x + y * y) - RING) - (THICK + 15 * Math.sin(a * 3 + .7) + 8 * Math.sin(a * 5 + 2));
  for (const [dx, dy, r] of DROPS) {
    const to = Math.sqrt((x - dx) * (x - dx) + (y - dy) * (y - dy)) - r;
    const near = Math.max(FLOW - Math.abs(d - to), 0) / FLOW;
    d = Math.min(d, to) - near * near * FLOW * .25;
  }
  return d;
}

/** what the room looks like in it, from below (-1) to above (1): a dark floor, a bright horizon, a blue sky */
const ROOM: readonly (readonly [number, readonly [number, number, number]])[] = [
  [-1, [236, 242, 246]], [-.72, [150, 172, 186]], [-.34, [58, 78, 92]], [-.03, [10, 18, 26]], [.02, [255, 255, 255]],
  [.2, [206, 234, 246]], [.5, [96, 156, 190]], [.8, [30, 74, 104]], [.93, [190, 226, 242]], [1, [255, 255, 255]],
];
/** and two coloured lamps at its sides: `[where, how wide, colour]` */
const LAMPS = [[.62, .16, [182, 240, 44]], [-.66, .14, [255, 122, 18]]] as const;

const STEPS = 1024;
const roomAt = memoLast(() => {
  const table = new Float32Array((STEPS + 1) * 3);
  let next = 1;
  for (let i = 0; i <= STEPS; i++) {
    const up = (i / STEPS) * 2 - 1;
    while (next < ROOM.length - 1 && up > ROOM[next][0]) next++;
    const [from, dark] = ROOM[next - 1], [to, light] = ROOM[next], t = (up - from) / (to - from);
    for (let n = 0; n < 3; n++) table[i * 3 + n] = dark[n] + (light[n] - dark[n]) * t;
  }
  return table;
});

/** Paints the metal into `pixels` (four numbers a spot, a spot a unit). */
export function pour(pixels: Uint8ClampedArray): void {
  const { left, top, wide, high } = REACH, field = measured(), room = roomAt();
  for (let j = 0; j < high - 1; j++) {
    for (let i = 0; i < wide - 1; i++) {
      const n = j * wide + i, d = field[n];
      if (d >= .6) continue;
      // which way it faces there: outwards at its edge, and more and more towards whoever looks at it
      const gx = field[n + 1] - d, gy = field[n + wide] - d, long = Math.sqrt(gx * gx + gy * gy) || 1;
      const out = 1 - Math.min(1, Math.max(0, -d / EDGE)), ahead = Math.sqrt(1 - out * out * .995);
      const nx = (gx / long) * out, ny = (-gy / long) * out;
      const up = Math.max(-1, Math.min(1, 2 * ahead * ny + .12 * Math.sin((i + left + 1150) * .012 + ny * 3)));
      const aside = 2 * ahead * nx, seen = Math.round((up + 1) * .5 * STEPS) * 3;
      for (let c = 0; c < 3; c++) {
        let shade = room[seen + c];
        for (const [where, width, colour] of LAMPS) {
          const lit = Math.max(0, 1 - Math.abs(aside - where) / width) * (up < 0 ? .8 : .18);
          shade += (colour[c] - shade) * lit;
        }
        pixels[n * 4 + c] = shade;
      }
      pixels[n * 4 + 3] = 255 * Math.min(1, .6 - d);
    }
  }

  /** how far each spot is; what lies well off the metal is told by one look at the middle of its block */
  function measured(): Float32Array {
    const all = new Float32Array(wide * high).fill(FLOW), block = 8;
    for (let y = 0; y < high; y += block) {
      for (let x = 0; x < wide; x += block) {
        if (distance(left + x + block / 2, top + y + block / 2) > 11) continue;
        for (let j = y; j < Math.min(high, y + block); j++) {
          for (let i = x; i < Math.min(wide, x + block); i++) all[j * wide + i] = distance(left + i, top + j);
        }
      }
    }
    return all;
  }
}

/** The metal as a picture, a pixel a unit (poured once: it is the same in every window). */
export const liquidMetal = memoLast((): HTMLCanvasElement => {
  const sheet = document.createElement('canvas');
  sheet.width = REACH.wide;
  sheet.height = REACH.high;
  const g = sheet.getContext('2d')!, picture = g.createImageData(REACH.wide, REACH.high);
  pour(picture.data);
  g.putImageData(picture, 0, 0);
  return sheet;
});
