// Things that are laid of bricks in more places than one: trees, bushes cut to a shape, roofs, benches, lanterns. Each over
// its own middle, on the ground; `moved` (lay.ts) puts it where it belongs.
import { pickWith } from '@/lib/rng';
import type { Brick } from '../data/builds';
import type { ModelFile } from '../data/modelSizes';
import { BRICK, BRICKS, heap, moved, pile, small, turnedBy, type Area } from './lay';

const over = (r: number): Area => ({ x: -r, z: -r, w: 2 * r, d: 2 * r });
/** how far the middle of a stud is from the upright through the middle */
const out = (x: number, z: number): number => Math.hypot(x + 0.5, z + 0.5);

/** a ball of leaves, `r` studs from its middle to its side */
export const ball = (r: number, colours: readonly string[], rnd: () => number): Brick[] => {
  const courses = Math.max(1, Math.round(2 * r * 8 / 9.6));
  return heap(small(BRICKS, 8, 2), over(Math.ceil(r)), 0, courses, colours, rnd, (x, y, z) => (
    (out(x, z) / r) ** 2 + ((y + 0.5) / courses * 2 - 1) ** 2 < 1.04
  ));
};

/** a cone of leaves, so many courses high */
export const cone = (r: number, courses: number, colours: readonly string[], rnd: () => number): Brick[] => (
  heap(small(BRICKS, 8, 2), over(Math.ceil(r)), 0, courses, colours, rnd, (x, y, z) => out(x, z) < Math.max(1, r * (1 - y / courses)))
);

/** A tree with a round crown on a trunk: so many bricks from the ground to its leaves, and a crown of several balls grown
 *  into one, `r` studs across to its side. */
export function tree(trunk: number, r: number, bark: string, leaves: readonly string[], rnd: () => number): Brick[] {
  const balls = [{ x: 0, y: 0, z: 0, r }, ...[0, 1, 2].map((i) => {
    const way = (i + rnd() * 0.6) * Math.PI * 2 / 3, far = r * (0.45 + rnd() * 0.2);
    return { x: Math.cos(way) * far, y: (rnd() - 0.6) * r * 0.5, z: Math.sin(way) * far, r: r * (0.62 + rnd() * 0.16) };
  })];
  const reach = Math.ceil(r * 1.5), courses = Math.ceil(r * 2 * 8 / 9.6) + 1, middle = courses / 2;
  return [
    ...pile('cylindrical/06_l394100', 0, 0, 0, trunk + 1, bark),
    ...heap(small(BRICKS, 12, 2), over(reach), trunk * BRICK, courses, leaves, rnd, (x, y, z) => balls.some((one) => (
      Math.hypot(x + 0.5 - one.x, (y + 0.5 - middle) * 9.6 / 8 - one.y, z + 0.5 - one.z) < one.r
    )), (x, z) => out(x, z) < 1),
  ];
}

/** the slopes a roof is laid of: three studs deep and two or four long, and one for its corners; they look west at a turn of 0 */
const SLOPES: readonly { what: ModelFile; long: number }[] = [{ what: 'wedge/50_l329700', long: 4 }, { what: 'wedge/32_l329800', long: 2 }];
const CORNER: ModelFile = 'wedge/46_l367500';

/** A roof that rises from all four sides, over `w` by `d` studs (even numbers of them, six or more): how many plates high it is
 *  says `hipHigh`. */
export function hipRoof(w: number, d: number, colour: string): Brick[] {
  const bricks: Brick[] = [];
  for (let i = 0; Math.min(w, d) - 4 * i >= 6; i++) {
    const [hx, hz, up] = [w / 2 - 2 * i, d / 2 - 2 * i, i * BRICK];
    [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([x, z], turn) => bricks.push({ what: CORNER, at: [x * (hx - 1.5), up, z * (hz - 1.5)], turn, colour }));
    for (const [turn, half, side] of [[0, hz, -1], [1, hx, 1], [2, hz, 1], [3, hx, -1]] as const) {
      const off = side * ((turn % 2 ? hz : hx) - 1.5);
      for (let at = 3 - half; at < half - 3;) {
        const { what, long } = SLOPES.find((one) => at + one.long <= half - 3)!, middle = at + long / 2;
        bricks.push({ what, at: turn % 2 ? [middle, up, off] : [off, up, middle], turn, colour });
        at += long;
      }
    }
  }
  return bricks;
}
export const hipHigh = (w: number, d: number): number => (Math.floor((Math.min(w, d) - 6) / 4) + 1) * BRICK;

/** A round dish, ten studs across and three plates high: every other course lies across the one under it, so that all of it
 *  hangs on its middle. */
export const dish = (colour: string): Brick[] => [0, 1, 2].flatMap((up) => turnedBy([
  { what: 'slim/40_l303000', at: [0, up, 0], colour },
  ...[-1, 1].flatMap((side): Brick[] => [{ what: 'slim/22_l303400', at: [side * 3, up, 0], colour }, { what: 'slim/08_l371000', at: [side * 4.5, up, 0], colour }]),
], up % 2));

/** a bench to sit on, whose back is to the north; and how many plates high its seat is */
export const SEAT = BRICK + 1;
export const bench = (wood: string, foot: string): Brick[] => [
  ...[-2.5, 2.5].map((x): Brick => ({ what: 'basic/04_l300400', at: [x, 0, 0], colour: foot })),
  ...[-0.5, 0.5].map((z): Brick => ({ what: 'tiles/06_l663600', at: [0, BRICK, z], colour: wood })),
  ...[-2.5, 2.5].map((x): Brick => ({ what: 'basic/00_l300500', at: [x, 0, -1.5], colour: foot })),
  { what: 'basic/14_l300900', at: [0, BRICK, -1.5], turn: 1, colour: wood }, { what: 'tiles/06_l663600', at: [0, 2 * BRICK, -1.5], colour: wood },
];

/** flowers of a bed, each a round plate on its leaf: `colour` says which stands on a stud, if any */
export function flowers({ x: x0, z: z0, w, d }: Area, up: number, colour: (x: number, z: number) => string | null): Brick[] {
  const bricks: Brick[] = [];
  for (let z = z0; z < z0 + d; z++) {
    for (let x = x0; x < x0 + w; x++) {
      const of = colour(x, z);
      if (of) bricks.push({ what: 'cylindrical/04_l614100', at: [x + 0.5, up, z + 0.5], colour: of });
    }
  }
  return bricks;
}

/** a bush in a tub: a ball or a cone, by chance */
export const tubbed = (leaves: readonly string[], rnd: () => number): Brick[] => [
  { what: 'cylindrical/16_l622200', at: [0, 0, 0], colour: pickWith(rnd, ['#8a4b2a', '#7d4325']) },
  ...moved(rnd() < 0.5 ? ball(3, leaves, rnd) : cone(2.5, 6, leaves, rnd), 0, BRICK, 0),
];
