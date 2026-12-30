// What a piece of the catalogue is built of: the original's own models, one or several, put together as bricks are on a table.
// Each is set down by the stud and by the plate, and a scale says how large all of it is drawn (lib/scale.ts). What room a
// piece takes follows from that, and so does all that is drawn of it: the piece, its building site, and what is seen of it
// before it is set down (components/world/Piece.tsx).
import { GRID_UNIT } from '@/lib/scale';
import type { SocketKind } from './keep';
import { drawnTo, measured, type ModelFile, type Size } from './modelSizes';

/** one model in a build */
export interface Brick {
  what: ModelFile;
  /** where the middle of its foot is: so many studs to the side (x) and to the front (z), and so many plates up. From where
   *  that is told is all the same, for a build stands over its own middle. */
  at: readonly [x: number, up: number, z: number];
  /** how many quarters it is turned to the left */
  turn?: number;
  /** what colour it is, if not its file's: a loose brick is yellow there */
  colour?: string;
}

export interface Build {
  /** metres to a unit of the models' files */
  unit: number;
  of: readonly Brick[];
}

/** a stud and a plate, in units of the models' files */
export const STUD_UNITS = 8, PLATE_UNITS = 3.2;

/** one brick of a build as it stands in the game: how far from the middle of the build's foot, and how far it is turned */
export interface Laid extends Pick<Brick, 'what' | 'colour'> { x: number; y: number; z: number; yaw: number }

/** Where the bricks of a build stand (metres), and how much room they take together: it stands over the origin, on the ground. */
export function layOut({ unit, of }: Build): { size: Size; bricks: Laid[] } {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  const spots = of.map(({ what, at: [x, up, z], turn = 0, colour }) => {
    const [w, h, d] = measured(what), spot = [x * STUD_UNITS, up * PLATE_UNITS, z * STUD_UNITS], half = turn % 2 ? [d / 2, 0, w / 2] : [w / 2, 0, d / 2];
    for (const i of [0, 1, 2]) {
      low[i] = Math.min(low[i], spot[i] - half[i]);
      high[i] = Math.max(high[i], spot[i] + (i === 1 ? h : half[i]));
    }
    return { what, colour, spot, yaw: turn * Math.PI / 2 };
  });
  const from = [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2];
  return {
    size: drawnTo(unit, [high[0] - low[0], high[1] - low[1], high[2] - low[2]]),
    bricks: spots.map(({ what, colour, spot, yaw }) => {
      const [x, y, z] = spot.map((v, i) => (v - from[i]) * unit);
      return { what, colour, x, y, z, yaw };
    }),
  };
}

/** a build that is one model, as that is or in a colour */
export const just = (what: ModelFile, unit: number, colour?: string): Build => ({ unit, of: [{ what, at: [0, 0, 0], colour }] });

/** The gate in the front of King Leo's castle, cut out of that: an arch 4 m wide between two posts, with a battlement on it,
 *  and a portcullis that goes up and down (components/world/MovingPieces.tsx). It is turned half round, so that its
 *  battlement looks to where the walls' do. */
const FRAME: Brick = { what: 'buildings/oc6098-2#gate', at: [0, 0, 0], turn: 2 };
export const GATE: Build = { unit: GRID_UNIT, of: [FRAME] };
/** how wide the way between its posts is (metres) */
export const GATEWAY = 64 * GRID_UNIT;

/** the grey that castles are of, and the brown that sets off their corners */
export const GREY = '#807f7f', BROWN = '#474134';

/** One of the two towers beside a gate, five studs wide: `side` is the way to it. Two panels of wall, one on the other, look
 *  out of it to the front and two to the back, and bricks lie across it where they are narrower. It is filled with bricks, or
 *  whoever stood in it as it was built would be caught there (testing/traps.ts). */
const tower = (side: -1 | 1): Brick[] => [
  ...[0, 18].flatMap((up): Brick[] => [
    { what: 'castle/14_l444400', at: [7.5 * side, up, -1], turn: 3, colour: GREY },
    { what: 'castle/14_l444400', at: [7.5 * side, up, 1], turn: 1, colour: GREY },
    ...[5.5, 9.5].flatMap((x) => [0, 15].map((more): Brick => ({ what: 'basic/12_l301000', at: [x * side, up + more, 0], colour: BROWN }))),
    ...[3, 9].map((more): Brick => ({ what: 'basic/06_l324500', at: [9.5 * side, up + more, 0], colour: GREY })),
  ]),
  ...[0, 9, 18, 27].map((up): Brick => ({ what: 'basic/28_l3014500', at: [7.5 * side, up, 0], colour: GREY })),
  ...[6, 9].map((x): Brick => ({ what: 'basic/04_l300400', at: [x * side, 36, -1.5], turn: 1, colour: GREY })),
];

/** ...and between two towers, as wide as a run of a castle's walls: 8 m */
export const GATEHOUSE: Build = { unit: GRID_UNIT, of: [FRAME, ...tower(-1), ...tower(1)] };

/** The low course that marks out on a castle's foundation what could stand there: a corner tower, a run of its walls, or what is
 *  in the middle of it. */
export const MARKED_OUT: Readonly<Record<SocketKind, Build>> = {
  corner: { unit: GRID_UNIT, of: [{ what: 'slim/48_l303300', at: [-2, 0, 0], colour: GREY }, { what: 'slim/40_l303000', at: [3, 0, 0], colour: '#8f8f8f' }] },
  wall: { unit: GRID_UNIT, of: [{ what: 'slim/48_l303300', at: [-5, 0, 0], turn: 1, colour: GREY }, { what: 'slim/48_l303300', at: [5, 0, 0], turn: 1, colour: '#8f8f8f' }] },
  centre: { unit: GRID_UNIT, of: [
    { what: 'slim/52_l345600', at: [-4, 0, 0], colour: GREY }, { what: 'slim/52_l345600', at: [2, 0, 0], colour: '#8f8f8f' },
    { what: 'slim/22_l303400', at: [6, 0, -3], colour: GREY }, { what: 'slim/20_l379500', at: [6, 0, 4], colour: '#8f8f8f' },
  ] },
};
