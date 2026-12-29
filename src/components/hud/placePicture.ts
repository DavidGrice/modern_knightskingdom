// The places the game has laid itself (OWN_DESTINATIONS), drawn for its maps out of what they are laid of: there is no file
// with a picture of one. The travel map shows a place as one sees it from a hilltop (pictureOf), and the map in play has its
// bricks from straight above on the land (bricksOnMap).
//
// Both are drawn on a canvas, brick by brick from the lowest to the highest, and those of one height from the back to the
// front: so each hides what it would hide. A picture is a hundred thousand strokes, which nobody is kept waiting for: it is
// painted a little at a time, and one sees the place being built. Only where every brick of the place lies is worked out in one
// go (deeps/plan.ts, gardens/plan.ts), once in a game: the frame in which the card first comes to that takes a few tenths of a second.
import { memoLast } from '@/lib/memo';
import { UNIT } from '@/lib/scale';
import type { Brick } from '@/game/data/builds';
import { measured, type ModelFile } from '@/game/data/modelSizes';
import { modelShape, turned } from '@/game/data/shapes';
import { LAND as HILLS, landAt as hillAt, PATH_LONG, pathAt, wayInX as wayToDeeps, WOODS as HILL_WOODS, YARD } from '@/game/deeps/land';
import { CHAMBERS, partOf } from '@/game/deeps/plan';
import { LAND_HALF, landAt as lawnAt, wayInX as wayToGardens, WOODS } from '@/game/gardens/land';
import { mazeOf, SIDE } from '@/game/gardens/maze';
import { GROUNDS, HEDGE, hedges, MAZE } from '@/game/gardens/plan';
import { theDeeps, theGardens } from '@/game/ownPlaces';

const STUD = 8 * UNIT, PLATE = 3.2 * UNIT;

/** a block of one colour (metres from the middle of its place), and that colour */
interface Box { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; colour: string }

export function boxesOf(bricks: readonly Brick[]): Box[] {
  return bricks.flatMap(({ what, at: [x, up, z], turn = 0, colour = '#9b9b9b' }) => modelShape(what, UNIT).blocks.map((block): Box => {
    const [a, b, c, d, e, f] = turned(block, turn);
    return { x0: a + x * STUD, y0: b + up * PLATE, z0: c + z * STUD, x1: d + x * STUD, y1: e + up * PLATE, z1: f + z * STUD, colour };
  })).sort(asOneSees);
}
const asOneSees = (a: Box, b: Box): number => a.y0 - b.y0 || a.z0 - b.z0;

/** where whoever looks is, and at what: turned so far to the east from straight north and looking down so steeply (radians), with
 *  so many pixels to a metre and the spot (x, y, z) in the middle of the picture */
interface View { turn: number; down: number; scale: number; x: number; y: number; z: number; middle: readonly [number, number] }

type Pen = CanvasRenderingContext2D;
type Corner = readonly [x: number, y: number, z: number];

function lookingFrom({ turn, down, scale, x, y, z, middle: [mx, my] }: View) {
  const [c, s, up, flat] = [Math.cos(turn), Math.sin(turn), Math.cos(down) * scale, Math.sin(down) * scale];
  return ([px, py, pz]: Corner): [number, number] => {
    const [dx, dz] = [px - x, pz - z];
    return [mx + (dx * c - dz * s) * scale, my + (dx * s + dz * c) * flat - (py - y) * up];
  };
}

/** `colour`, so much brighter or darker */
function lit(colour: string, by: number): string {
  const n = parseInt(colour.slice(1), 16);
  return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.min(255, Math.round(v * by))).join(' ')})`;
}

function side(pen: Pen, to: (at: Corner) => [number, number], corners: readonly Corner[], colour: string): void {
  pen.fillStyle = pen.strokeStyle = colour; // (its edge as well, or the ground would show between one and the next)
  pen.beginPath();
  corners.forEach((corner, i) => { const [x, y] = to(corner); if (i) pen.lineTo(x, y); else pen.moveTo(x, y); });
  pen.closePath();
  pen.fill();
  pen.stroke();
}

/** work that can be broken off after every step, and gone on with */
type Steps = Generator<void, void>;

/** `boxes`, in the order boxesOf has them: their tops, and the two sides that are seen where one does not look straight down */
function* draw(pen: Pen, view: View, boxes: readonly Box[]): Steps {
  const to = lookingFrom(view), east = view.turn > 0;
  pen.lineWidth = 0.4;
  for (const { x0, y0, z0, x1, y1, z1, colour } of boxes) {
    if (view.down < Math.PI / 2) {
      const x = east ? x1 : x0;
      side(pen, to, [[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], lit(colour, 0.62));
      side(pen, to, [[x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [x1, y0, z1]], lit(colour, 0.84));
    }
    side(pen, to, [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], lit(colour, 1.1));
    yield;
  }
}

/** what `bricks` and `besides` are drawn as, in the order of boxesOf: some of the bricks in every step */
function* boxesOfAll(bricks: readonly Brick[], besides: readonly Box[] = []): Laying {
  const all = [...besides];
  for (let i = 0; i < bricks.length; i += SOME) {
    all.push(...boxesOf(bricks.slice(i, i + SOME)));
    yield;
  }
  return all.sort(asOneSees);
}
type Laying = Generator<void, Box[]>;
const SOME = 1500;

/** what a place is drawn of */
interface Drawn {
  boxes: () => Laying;
  /** what lies under its land, and is seen through that */
  under?: () => Laying;
  half: number;
  heightAt: (x: number, z: number) => number;
  /** the ways trodden over its land, as the spots each goes by (metres from the middle) */
  ways: readonly (readonly Spot[])[];
  woods: { tall: readonly Tree[]; low: readonly Tree[] };
  view: Pick<View, 'turn' | 'down' | 'x' | 'y' | 'z'> & { wide: number };
}
type Spot = readonly [x: number, z: number];
interface Tree { x: number; y: number; z: number; scale: number }

/** how far the earth is seen to be dug away round the mine (metres) */
const RIM = 1.1;
/** the dark in the mouth of the mine */
const MOUTH: Box = { x0: (CHAMBERS.turning.x - 9) * STUD, x1: (CHAMBERS.turning.x + 9) * STUD, z0: -9 * STUD, z1: -3 * STUD, y0: 0.05, y1: 9 * 3 * PLATE, colour: '#14100c' };

/** the way in to a place, from the south, whose middle is at `at(z)`: from so far south of the middle on, to so far */
const wayIn = (from: number, to: number, at: (z: number) => number): Spot[] => Array.from({ length: Math.floor((to - from) / 2) }, (_, i) => [at(from + i * 2), from + i * 2]);

const PLACES: Record<string, Drawn> = {
  'queens-gardens': {
    // (with the maze of a day that never comes, for the first of a game is 0: the picture gives none away)
    *boxes() {
      const walks = theGardens();
      yield;
      const { stand, sink } = hedges(mazeOf(-1));
      yield;
      return yield* boxesOfAll([...walks, ...stand, ...sink]);
    },
    half: LAND_HALF, heightAt: lawnAt, ways: [wayIn((GROUNDS.z + GROUNDS.d) * STUD, LAND_HALF, wayToGardens)], woods: WOODS,
    view: { turn: -0.42, down: 0.62, x: 0, y: 0, z: 8, wide: 158 },
  },
  'jewel-deeps': {
    boxes: () => boxesOfAll(bricksOfDeeps(false), [MOUTH]),
    *under() {
      const { floors } = theDeeps();
      yield;
      return yield* boxesOfAll(bricksOfDeeps(true), boxesOf(floors.filter((brick) => partOf(brick) !== 'open')).map((box): Box => (
        { x0: box.x0 - RIM, x1: box.x1 + RIM, z0: box.z0 - RIM, z1: box.z1 + RIM, y0: box.y0 - 0.2, y1: box.y1 - 0.2, colour: '#4d3a26' }
      )));
    },
    half: HILLS.half * STUD, heightAt: (x, z) => hillAt(x / STUD, z / STUD),
    ways: [
      wayIn((YARD.z + YARD.d - 4) * STUD, HILLS.half * STUD, (z) => wayToDeeps(z / STUD) * STUD),
      Array.from({ length: 81 }, (_, i): Spot => { const [x, z] = pathAt(PATH_LONG * i / 80); return [x * STUD, z * STUD]; }),
    ],
    woods: HILL_WOODS,
    view: { turn: 0.3, down: 0.6, x: 0, y: 3, z: -22, wide: 118 },
  },
};

/** how wide and high the picture is */
export const PICTURE = [640, 440] as const;
const GRASS = '#3f9a37', EARTH = '#b99c63', LEAVES = ['#276d2c', '#348a3a'], TRUNK = '#5c3919', TALL: ModelFile = 'scenery/l347100', PINE: ModelFile = 'scenery/l243500';

/** how broad a way is (metres) */
const BROAD = 4.6;
function drawWays(pen: Pen, view: View, { ways, heightAt }: Drawn): void {
  const to = lookingFrom(view);
  [pen.strokeStyle, pen.lineWidth, pen.lineJoin] = [EARTH, BROAD * view.scale, 'round'];
  for (const way of ways) {
    pen.beginPath();
    way.forEach(([x, z], i) => { const at = to([x, heightAt(x, z), z]); if (i) pen.lineTo(...at); else pen.moveTo(...at); });
    pen.stroke();
  }
}

function* drawLand(pen: Pen, view: View, place: Drawn): Steps {
  const { half, heightAt, woods, view: { wide } } = place;
  const to = lookingFrom(view), fine = 3, reach = Math.min(half, wide * 1.4), ground = ([x, z]: Spot): Corner => [x, heightAt(x, z), z];
  pen.lineWidth = 0.6;
  for (let z = -reach; z < reach; z += fine) {
    for (let x = -reach; x < reach; x += fine) {
      const [a, b, c, d] = ([[x, z], [x, z + fine], [x + fine, z + fine], [x + fine, z]] as const).map(ground);
      // the light comes from over the left shoulder: what falls away to the south-west is bright
      const slope = ((a[1] + d[1] - b[1] - c[1]) + (c[1] + d[1] - a[1] - b[1])) / (2 * fine);
      side(pen, to, [a, b, c, d], lit(GRASS, 1 + Math.max(-0.4, Math.min(0.2, slope * 0.55)) + 0.03 * Math.sin(x * 1.7 + z * 2.3)));
    }
    yield;
  }
  drawWays(pen, view, place);
  const trees = [...woods.tall.map((tree) => ({ ...tree, what: TALL })), ...woods.low.map((tree) => ({ ...tree, what: PINE }))];
  for (const { x, y, z, what, scale: times } of trees.sort((a, b) => a.z - b.z)) {
    const [broad, tall] = measured(what).map((v) => v * UNIT * times * view.scale), high = tall * Math.cos(view.down) + broad * 0.3, [px, py] = to([x, y, z]);
    pen.fillStyle = TRUNK;
    pen.fillRect(px - broad * 0.07, py - high * 0.35, broad * 0.14, high * 0.35);
    // a dark crown, and a lighter one in it to the side the light is on
    for (const [i, colour] of LEAVES.entries()) {
      const half = broad / 2 * (1 - i * 0.3), mx = px - i * broad * 0.1;
      pen.fillStyle = colour;
      pen.beginPath();
      if (what === PINE) for (const foot of [0.15, 0.4, 0.62]) { pen.moveTo(mx - half * (1.15 - foot), py - high * foot); pen.lineTo(mx + half * (1.15 - foot), py - high * foot); pen.lineTo(mx, py - high * Math.min(1, foot + 0.42)); }
      else pen.ellipse(mx, py - high * (0.62 + i * 0.05), half, high * (0.38 - i * 0.12), 0, 0, Math.PI * 2);
      pen.fill();
    }
  }
}

/** the whole picture of a place */
function* drawPlace(pen: Pen, drawn: Drawn): Steps {
  const { wide, ...from } = drawn.view, view: View = { ...from, scale: PICTURE[0] / wide, middle: [PICTURE[0] / 2, PICTURE[1] * 0.55] };
  pen.fillStyle = lit(GRASS, 0.9);
  pen.fillRect(0, 0, ...PICTURE);
  yield* drawLand(pen, view, drawn);
  for (const part of [drawn.under, drawn.boxes]) {
    if (!part) continue;
    yield* draw(pen, view, yield* part());
  }
}

/** a picture, and what is still to be done to it */
interface Painted { picture: HTMLCanvasElement; rest: Steps | null }
const pictures = new Map<string, Painted>();
/** One of those places, as the travel map shows it: as far as it is painted, once that has gone on for `ms` milliseconds more. Null
 *  if it is none of them, or if nothing can be painted here. */
export function pictureOf(place: string, ms = Infinity): { picture: HTMLCanvasElement; isDone: boolean } | null {
  let known = pictures.get(place);
  if (!known) {
    const drawn = PLACES[place], picture = drawn && document.createElement('canvas'), pen = picture?.getContext('2d');
    if (!pen) return null;
    [picture.width, picture.height] = PICTURE;
    pictures.set(place, known = { picture, rest: drawPlace(pen, drawn) });
  }
  for (const until = performance.now() + ms; known.rest && performance.now() < until;) if (known.rest.next().done) known.rest = null;
  return { picture: known.picture, isDone: !known.rest };
}

/** what of a place its map in play shows: the Gardens, but no way through their maze; and of the Deeps the mine for whoever is
 *  down there, and else what is in the open */
const gardensFromAbove = memoLast(() => boxesOf([...theGardens()]).concat({
  x0: (MAZE.x - SIDE / 2) * STUD, x1: (MAZE.x + SIDE / 2) * STUD, z0: (MAZE.z - SIDE / 2) * STUD, z1: (MAZE.z + SIDE / 2) * STUD, y0: 0, y1: HEDGE * 3 * PLATE, colour: '#1f7a34',
}));
function bricksOfDeeps(beneath: boolean): Brick[] {
  const { faces, floors, works, crystals } = theDeeps();
  return beneath ? [...floors, ...works, ...crystals].filter((brick) => partOf(brick) !== 'open') : [...faces, ...floors, ...works].filter((brick) => partOf(brick) !== 'deep');
}

/** Draws the bricks of `place`, and the ways that lead to them, from straight above, `scale` pixels to a metre, its middle at
 *  (x, y). */
export function bricksOnMap(pen: Pen, place: string, beneath: boolean, scale: number, x: number, y: number): void {
  const drawn = PLACES[place], view: View = { turn: 0, down: Math.PI / 2, scale, x: 0, y: 0, z: 0, middle: [x, y] };
  if (!drawn) return;
  if (!beneath) drawWays(pen, view, drawn);
  for (const _ of draw(pen, view, place === 'queens-gardens' ? gardensFromAbove() : boxesOf(bricksOfDeeps(beneath))));
}
