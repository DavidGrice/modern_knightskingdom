// What is laid by hand of the original's loose bricks (farmBuilds.ts, campBuilds.ts, hallBuilds.ts, workBuilds.ts, landBuilds.ts,
// gearBuilds.ts) is told in the words of this file.
//
// A brick is told by its corner: at the left (x), on the ground (up), at the back (z), in studs and in plates.
import { GREY, STUD_UNITS, type Brick } from './builds';
import { measured, type ModelFile } from './modelSizes';

/** King Leo's blue and red, and the white of linen */
export const BLUE = '#00169e', RED = '#980000', WHITE = '#e8e4d8';
/** stone and timber, in three shades each, hay, sackcloth, and water */
export const STONE = [GREY, '#8f8f8f', '#6f6f6f'], WOOD = ['#7a4d22', '#6b4d2f', '#5c3b1b'], HAY = '#ddc763', SACK = '#c59567', WATER = '#4f93c4';

export const upTo = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
const studs = (units: number): number => Math.round(units / STUD_UNITS);

/** a model with its corner at (x, up, z), whichever way it is turned */
export function lay(what: ModelFile, x: number, up: number, z: number, colour?: string, turn = 0): Brick {
  const [w, , d] = measured(what).map(studs), [across, deep] = turn % 2 ? [d, w] : [w, d];
  return { what, at: [x + across / 2, up, z + deep / 2], turn, colour };
}

/** bricks and plates a stud wide, by how many studs they are long */
const BRICKS = {
  1: 'basic/00_l300500', 2: 'basic/04_l300400', 3: 'basic/10_l362200', 4: 'basic/12_l301000', 6: 'basic/14_l300900',
  8: 'basic/18_l300800', 10: 'basic/20_l611100', 12: 'basic/22_l611200',
} as const satisfies Record<number, ModelFile>;
export const PLATES = {
  1: 'slim/00_l302400', 2: 'slim/02_l302300', 3: 'slim/06_l362300', 4: 'slim/08_l371000', 6: 'slim/10_l366600', 8: 'slim/12_l346000',
} as const satisfies Record<number, ModelFile>;

/** End to end from (x, up, z) along x or z: how long each is, and its colour. One without a colour leaves room for something. */
function row<Long extends number>(kind: Readonly<Record<Long, ModelFile>>, way: 'x' | 'z', x: number, up: number, z: number, of: readonly (readonly [Long, string?])[]): Brick[] {
  let along = 0;
  return of.flatMap(([long, colour]) => {
    const from = along;
    along += long;
    if (!colour) return [];
    return way === 'x' ? lay(kind[long], x + from, up, z, colour, 1) : lay(kind[long], x, up, z + from, colour);
  });
}
export const bricks = (way: 'x' | 'z', x: number, up: number, z: number, ...of: (readonly [keyof typeof BRICKS, string?])[]) => row(BRICKS, way, x, up, z, of);
export const plates = (way: 'x' | 'z', x: number, up: number, z: number, ...of: (readonly [keyof typeof PLATES, string?])[]) => row(PLATES, way, x, up, z, of);
/** a post one stud thick, of so many bricks on one another */
export const post = (x: number, up: number, z: number, high: number, colour: string): Brick[] => upTo(high).map((i) => lay(BRICKS[1], x, up + 3 * i, z, colour));
/** a board that stands on its end, as tall as five bricks */
export const board = (x: number, up: number, z: number, colour: string) => lay('basic/02_l245300', x, up, z, colour);

/** the slopes of a steep roof, by how many studs they are long */
const SLOPES = { 2: 'wedge/14_l303900', 3: 'wedge/30_l303800', 4: 'wedge/40_l303700', 8: 'wedge/44_l444500' } as const satisfies Record<number, ModelFile>;
/** A steep roof eight studs wide, its ridge along z: how long the slopes are that lie end to end from the back, a few on one
 *  another to either side, and their colour. (An odd length ends in a brick that slopes to the front as well, so it is for the
 *  end of a roof.) */
export const steepRoof = (up: number, ...of: (readonly [keyof typeof SLOPES, string])[]): Brick[] => {
  let from = 0;
  return of.flatMap(([long, colour]) => {
    const z = from;
    from += long;
    return [
      ...upTo(3).flatMap((i) => [lay(SLOPES[long], i, up + 3 * i, z, colour), lay(SLOPES[long], 6 - i, up + 3 * i, z, colour, 2)]),
      ...upTo(Math.floor(long / 2)).map((i) => lay('wedge/16_l304300', 3, up + 9, z + 2 * i, colour)),
      ...(long % 2 ? [lay('wedge/02_l304800', 3, up + 9, z + long - 1, colour, 2)] : []),
    ];
  });
};
