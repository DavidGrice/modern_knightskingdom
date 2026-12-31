// The places that the game has laid itself of bricks (OWN_DESTINATIONS), as a map has them. Nobody has told what their land is made of:
// each stud there is what the highest brick over it looks like, a hedge where it is green and high, water where it is blue. So
// whatever is laid there is on the map as it is.
import { Color, SRGBColorSpace } from 'three';
import { kindNumber, type Built, type KindGrid, type Land, type LandKind, type Tree } from '@/lib/land';
import { memoEach } from '@/lib/memo';
import { UNIT } from '@/lib/scale';
import type { Point } from '@/lib/outlines';
import { blocksOf, STUD } from '../brickwork/blocks';
import { hollowAt, type Rock } from '../brickwork/rock';
import type { Brick } from '../data/builds';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { LAND as HILLS, onMesh, PATH_LONG, pathAt, wayInX as wayToDeeps, WOODS as HILL_WOODS, YARD } from '../deeps/land';
import { BRIDGE, HUT, isWet, partOf, SORTING, TOWER } from '../deeps/plan';
import { LAND_HALF, wayInX as wayToGardens, WOODS as QUEENS_WOODS } from '../gardens/land';
import { SIDE } from '../gardens/maze';
import { GROUNDS, MAZE } from '../gardens/plan';
import { surveyVisited } from '../ground';
import { theDeeps, theGardens } from '../ownPlaces';
import { measured } from '../data/modelSizes';
import { shoreAt, WATER } from '../realm/country';
import { LOTS, type RealmPlace } from '../realm/plan';
import { wildPlace } from '../wilds';
import { giantsOf, treesOf as wildTrees } from '../wilds/laid';
import { wildY } from '../wilds/land';
import { reliefOf } from './landscape';
import { branchesOf } from './pieces';

/** what grows as high as this over the lawn is a hedge, and any other brick as high as that is a wall (metres) */
const HEDGE_HIGH = 0.6, WALL_HIGH = 1.3;

const looks = memoEach((colour: string) => {
  const { h, s, l } = new Color(colour).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace), hue = h * 360;
  return { hue, s, l, grows: (s > 0.2 && hue > 70 && hue < 170) || (s > 0.3 && hue > 290 && hue < 350) }; // (leaves, and blossom)
});
/** What a brick is whose top is so far up, or null for one that does not say so: a flower, a flag, a roof. That is what lies under it. */
function asItLooks(colour: string, up: number): LandKind | null {
  const { hue, s, l, grows } = looks(colour);
  if (grows) return up > HEDGE_HIGH ? 'hedge' : 'grass';
  if (s > 0.6) return null;
  if (up > WALL_HIGH) return 'wall';
  if (s > 0.2 && hue > 175 && hue < 250) return 'water';
  return s > 0.25 ? 'path' : l < 0.25 ? 'rock' : 'floor'; // (a black square of the chessboard is as dark as rock)
}

/** a rectangle from its north-west corner, in studs from the middle of a place */
export interface Area { x: number; z: number; w: number; d: number }
/** a grid of an area's studs: each of its points is in the middle of one */
const gridOf = ({ x, z, w, d }: Area, origin: { x: number; z: number }, kinds: Uint8Array): KindGrid => (
  { x0: origin.x + (x + 0.5) * STUD, z0: origin.z + (z + 0.5) * STUD, step: STUD, cols: w, rows: d, kinds }
);
/** What some bricks are from straight above, stud by stud over an area (told in studs from the middle of the place, as they are).
 *  `land`: how high there is land over each stud there (metres), under which no brick is seen. */
function fromAbove(
  area: Area, origin: { x: number; z: number }, bricks: readonly Brick[], kindOf: (colour: string, up: number) => LandKind | null, bare: LandKind,
  land?: (x: number, z: number) => number,
): KindGrid {
  const { x: west, z: north, w, d } = area;
  const kinds = new Uint8Array(w * d).fill(kindNumber(bare)), tops = new Float32Array(w * d).fill(-Infinity);
  const from = (at: number, edge: number, many: number): number => Math.min(many, Math.max(0, Math.round(at / STUD - edge)));
  for (const { x0, x1, z0, z1, y1, colour } of blocksOf(bricks)) {
    const seen = kindOf(colour, y1), kind = seen && kindNumber(seen);
    if (kind === null) continue;
    for (let row = from(z0, north, d); row < from(z1, north, d); row++) {
      for (let col = from(x0, west, w), n = row * w + col; col < from(x1, west, w); col++, n++) if (y1 > tops[n]) { tops[n] = y1; kinds[n] = kind; }
    }
  }
  if (land) kinds.forEach((_, n) => { if (tops[n] > -Infinity && tops[n] < land(west + (n % w) + 0.5, north + Math.floor(n / w) + 0.5)) kinds[n] = kindNumber(bare); });
  return gridOf(area, origin, kinds);
}
/** What one walks on in a rock, stud by stud: its floors, and the steps from one to the next. All the rest is rock. */
function insideOf(rock: Rock, origin: { x: number; z: number }, floorAt: (x: number, course: number, z: number) => LandKind): KindGrid {
  const { x: west, z: north, w, d } = rock.area;
  return gridOf(rock.area, origin, Uint8Array.from({ length: w * d }, (_, n) => {
    const x = west + (n % w), z = north + Math.floor(n / w), space = hollowAt(rock, x, z);
    return kindNumber(space ? floorAt(x, space[0], z) : 'rock');
  }));
}

/** how much of a tree's breadth its crown is, and half the breadth of a way (metres) */
const CROWN = 0.8;
export const WAY_HALF = 2.3;
type Woods = Record<'tall' | 'low', readonly { x: number; z: number; scale: number }[]>;
export const treesOf = ({ tall, low }: Woods, origin: { x: number; z: number }): Tree[] => ([['scenery/l347100', tall], ['scenery/l243500', low]] as const).flatMap(([model, those]) => (
  those.map(({ x, z, scale }) => ({ x: origin.x + x, z: origin.z + z, r: CROWN * branchesOf(model, UNIT * scale) }))
));
/** from so far south on to so far (metres), always in the middle of the way */
const wayIn = (from: number, to: number, middle: (z: number) => number): Point[] => (
  Array.from({ length: Math.floor((to - from) / 4) + 1 }, (_, i) => { const z = from + ((to - from) * i) / Math.floor((to - from) / 4); return [middle(z), z]; })
);
/** the middle of a rectangle of studs, and half its sides, in the world */
export const inWorld = ({ x, z, w, d }: Area, origin: { x: number; z: number }) => (
  { x: origin.x + (x + w / 2) * STUD, z: origin.z + (z + d / 2) * STUD, turn: 0, halfX: (w / 2) * STUD, halfZ: (d / 2) * STUD }
);

/** the hill's mesh and the rock of the quarry meet nowhere to the hair: what lies no farther under it than this is seen (metres) */
const BARELY = 1;

type Laid = Omit<Land, 'relief' | 'patches'>;
const LAID: Readonly<Record<string, (origin: { x: number; z: number }, beneath: boolean) => Laid>> = {
  // (its maze is a square of hedge there, and no way through it to be seen)
  'queens-gardens': (origin) => {
    const maze: Area = { x: MAZE.x - SIDE / 2, z: MAZE.z - SIDE / 2, w: SIDE, d: SIDE }, grid = fromAbove(GROUNDS, origin, theGardens(), asItLooks, 'grass');
    const [hedge, col, row] = [kindNumber('hedge'), maze.x - GROUNDS.x, maze.z - GROUNDS.z];
    for (let i = 0; i < maze.d; i++) grid.kinds.fill(hedge, (row + i) * grid.cols + col, (row + i) * grid.cols + col + maze.w);
    return {
      beyond: 'grass', grid, trees: treesOf(QUEENS_WOODS, origin), built: [],
      ways: [{ half: WAY_HALF, line: wayIn((GROUNDS.z + GROUNDS.d) * STUD, LAND_HALF, wayToGardens).map(([x, z]): Point => [origin.x + x, origin.z + z]) }],
    };
  },
  'jewel-deeps': (origin, beneath) => {
    const { rock, faces, floors } = theDeeps(), area: Area = { x: -120, z: -250, w: 250, d: 350 };
    if (beneath) {
      return {
        beyond: 'rock', grid: insideOf(rock, origin, (x, course, z) => (isWet(x, course, z) ? 'water' : 'earth')), trees: [], ways: [],
        built: BRIDGE.map((one): Built => ({ kind: 'bridge', ...inWorld(one, origin) })),
      };
    }
    const stone = (_: string, up: number): LandKind => (up > 0.7 ? 'ochre' : 'earth'), seen = [...faces, ...floors].filter((brick) => partOf(brick) !== 'deep');
    return {
      beyond: 'grass', grid: fromAbove(area, origin, seen, stone, 'grass', (x, z) => onMesh(x, z) - BARELY), trees: treesOf(HILL_WOODS, origin),
      ways: [
        wayIn((YARD.z + YARD.d - 4) * STUD, HILLS.half * STUD, (z) => wayToDeeps(z / STUD) * STUD),
        Array.from({ length: 41 }, (_, i): Point => { const [x, z] = pathAt((PATH_LONG * i) / 40); return [x * STUD, z * STUD]; }),
      ].map((line) => ({ half: WAY_HALF, line: line.map(([x, z]): Point => [origin.x + x, origin.z + z]) })),
      built: [
        { kind: 'house', ...inWorld({ x: HUT.x - HUT.w / 2, z: HUT.z - HUT.d / 2, w: HUT.w, d: HUT.d }, origin) },
        { kind: 'tent', ...inWorld({ x: SORTING.x - 10, z: SORTING.z - 3, w: 20, d: 6 }, origin) },
        { kind: 'tower', ...inWorld({ x: TOWER.x - TOWER.wide / 2, z: TOWER.z - TOWER.wide / 2, w: TOWER.wide, d: TOWER.wide }, origin) },
      ],
    };
  },
};

/** What the land of a wild place is made of: the country's own, and what its plan says there is instead. */
function inTheWild(place: RealmPlace, { x: ox, z: oz }: { x: number; z: number }): Laid {
  const { halfX, halfZ } = LOTS[place], { kind, built = [], ways } = wildPlace(place)!, step = 2, cols = (2 * halfX) / step, rows = (2 * halfZ) / step, kinds = new Uint8Array(cols * rows);
  for (let j = 0, n = 0; j < rows; j++) for (let i = 0; i < cols; i++, n++) {
    const x = (i + 0.5) * step - halfX, z = (j + 0.5) * step - halfZ, y = wildY(place, x, z);
    kinds[n] = kindNumber(y < WATER ? 'water' : kind?.(x, z, y) ?? (shoreAt(ox + x, oz + z) < 34 ? 'sand' : 'grass'));
  }
  const giants = giantsOf(place).filter(({ leaves }) => !leaves).map(({ what, x, z, yaw, scale }): Built => { const [w, , d] = measured(what); return { kind: 'wall', x: ox + x, z: oz + z, turn: yaw, halfX: (w / 2) * UNIT * scale, halfZ: (d / 2) * UNIT * scale }; });
  return {
    beyond: 'grass', grid: { x0: ox - halfX + step / 2, z0: oz - halfZ + step / 2, step, cols, rows, kinds }, trees: treesOf(wildTrees(place), { x: ox, z: oz }),
    ways: ways.map((line) => ({ half: WAY_HALF, line: line.map(([x, z]): Point => [ox + x, oz + z]) })), built: [...giants, ...built.map((one) => ({ ...one, x: ox + one.x, z: oz + one.z }))],
  };
}

/** the land of such a place, the mine under it for whoever is `beneath`; none if it is another kind of place */
export function ownLand(place: string, beneath: boolean): Land | null {
  const { origin } = WORLD_DESTINATION_BY_ID[place], laid = wildPlace(place) ? inTheWild(place as RealmPlace, origin) : LAID[place]?.(origin, beneath), survey = beneath ? null : surveyVisited(false);
  return laid ? { ...laid, patches: [], ...(survey && { relief: reliefOf(survey) }) } : null;
}
