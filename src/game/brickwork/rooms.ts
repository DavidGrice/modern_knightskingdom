// The rooms inside buildings (data/interiors.ts), laid of the original's loose bricks: a floor, four walls with a door in the
// one to the north, and a ceiling of boards on beams. What stands in a room is no part of this.
import { memoEach } from '@/lib/memo';
import { hashId, mulberry32 } from '@/lib/rng';
import type { Brick } from '../data/builds';
import { INTERIORS, WALLS_OUT } from '../data/interiors';
import { BLUE, board, lay as set, post, RED, STONE, upTo, WOOD } from '../data/laying';
import { PLATE, STUD, type Colours } from './floors';
import { BRICK, BRICKS, lay, moved, small, TILES, type Area } from './lay';

interface Style {
  /** boards that run from the door inward, or square flags in two colours */
  floor: { boards: Colours } | { flags: readonly [string, string] };
  /** the colours of a course of the walls, counted from the floor */
  walls: (course: number) => Colours;
  ceiling: Colours;
  beams: string;
  /** how many studs wide its door is, 2 if nothing is said; a room whose door is among its furniture has none here */
  door?: keyof typeof ARCHES | null;
}

const DARK = ['#6f6f6f', '#66666a'], DAUB = ['#e0cd98', '#d9c48c', '#e6d5a4'], OLD = ['#6f6a63', '#7a756c', '#645f58'];
const onStone = (above: Colours, courses = 2) => (course: number): Colours => (course < courses ? STONE : above);

/** what goes over a doorway, by how many studs wide that is: it lies on a post to either side */
const ARCHES = { 2: 'arches/04_l618200', 4: 'arches/10_l330700' } as const;
/** how many courses high the posts are; an arch is two more */
const POSTS = 3;

/** each as its building is from outside (data/farmBuilds.ts), or as becomes what it is for */
const STYLES: Readonly<Record<string, Style>> = {
  keep: {
    floor: { flags: ['#a3a29a', '#6e5a48'] }, walls: (course) => (course === 0 ? DARK : course === 9 ? [BLUE] : course === 10 ? [RED] : STONE),
    ceiling: WOOD, beams: WOOD[2], door: 4,
  },
  stable: { floor: { boards: WOOD }, walls: onStone(WOOD), ceiling: WOOD, beams: WOOD[2] },
  hut: { floor: { boards: WOOD }, walls: onStone(DAUB), ceiling: ['#cfa73a', '#c59b30'], beams: WOOD[2] },
  tavern: { floor: { boards: WOOD }, walls: onStone(DAUB, 3), ceiling: WOOD, beams: WOOD[2] },
  storehouse: { floor: { boards: WOOD }, walls: onStone(WOOD), ceiling: WOOD, beams: WOOD[2] },
  'oc6094-2': { floor: { flags: ['#5f5b55', '#6a655e'] }, walls: () => OLD, ceiling: OLD, beams: OLD[2], door: null },
  c6_jail: { floor: { flags: ['#5f5b55', '#6a655e'] }, walls: () => OLD, ceiling: WOOD, beams: WOOD[2] },
  oc6094b5: { floor: { flags: ['#5f5b55', '#6a655e'] }, walls: (course) => (course ? STONE : DARK), ceiling: WOOD, beams: WOOD[2] },
  tower: { floor: { boards: WOOD }, walls: (course) => (course ? STONE : DARK), ceiling: WOOD, beams: WOOD[2] },
  oc6098b3: { floor: { flags: ['#a3a29a', BLUE] }, walls: (course) => (course === 0 ? DARK : course === 5 ? ['#c9a227'] : STONE), ceiling: STONE, beams: DARK[0] },
};

/** how far one beam of the ceiling is from the next, in studs */
const BETWEEN_BEAMS = 5;

/** The room of a building of `type`, about its middle, the top of its floor at 0. Its walls and its ceiling are where
 *  data/interiors.ts says, which need be at no whole stud: whatever is laid beyond that is behind them. */
export const roomOf = memoEach((type: string): Brick[] => {
  const { halfX, halfZ, height } = INTERIORS[type], { floor, walls, ceiling, beams, door = 2 } = STYLES[type], rnd = mulberry32(hashId(type));
  const [x, z] = [halfX, halfZ].map((half) => (half + WALLS_OUT) / STUD), top = height / PLATE;
  const [w, d] = [x, z].map((far) => 2 * Math.ceil(far)), courses = Math.ceil(top / BRICK) + 1;
  const all: Area = { x: -w / 2 - 1, z: -d / 2 - 1, w: w + 2, d: d + 2 };

  const row = small(BRICKS, 8, 1), planks = small(TILES, 8, 1);
  const wall = (area: Area, inDoorway: (at: number, course: number) => boolean = () => false): Brick[] => (
    upTo(courses).map((i) => lay(row, area, i * BRICK, walls(i), rnd, (sx) => !inDoorway(sx, i), i % 2 === 1)).flat()
  );
  const boards = (up: number, colours: Colours): Brick[] => (
    upTo(all.w).map((i) => lay(planks, { ...all, x: all.x + i, w: 1 }, up, colours, rnd, undefined, i % 2 === 1)).flat()
  );
  const half = door ? door / 2 + 1 : 0;
  return [
    ...('boards' in floor ? boards(-1, floor.boards) : flags(all, -1, floor.flags)),
    ...moved(wall({ x: 0, z: all.z + 1, w: 1, d }), -x - 1, 0, 0), ...moved(wall({ x: 0, z: all.z + 1, w: 1, d }), x, 0, 0),
    ...moved(wall({ x: all.x, z: 0, w: all.w, d: 1 }), 0, 0, z),
    ...moved(wall({ x: all.x, z: 0, w: all.w, d: 1 }, (at, course) => Math.abs(at + 0.5) < half && course < POSTS + 2), 0, 0, -z - 1),
    ...(door ? moved([
      ...[-half, half - 1].flatMap((side) => post(side, 0, 0, POSTS, WOOD[2])),
      set(ARCHES[door], -half, POSTS * BRICK, 0, WOOD[2], 1), ...upTo(door).map((i) => board(i - door / 2, 0, -1, WOOD[i % 2])),
    ], 0, 0, -z - 1) : []),
    // the ceiling: beams across, their undersides as high as the room is, and boards on them
    ...upTo(Math.floor(d / BETWEEN_BEAMS) + 1).map((i) => (
      moved(lay(row, { x: all.x, z: 0, w: all.w, d: 1 }, 0, [beams], rnd), 0, top, (i - Math.floor(d / BETWEEN_BEAMS) / 2) * BETWEEN_BEAMS - 0.5)
    )).flat(),
    ...moved(boards(0, ceiling), 0, top + BRICK, 0),
  ];
});

/** square flags, two studs wide, in turns of two colours */
function flags({ x, z, w, d }: Area, up: number, colours: readonly [string, string]): Brick[] {
  return upTo(Math.ceil(w / 2) * Math.ceil(d / 2)).map((i) => {
    const [a, b] = [i % Math.ceil(w / 2), Math.floor(i / Math.ceil(w / 2))];
    return set('tiles/10_l306800', x + 2 * a, up, z + 2 * b, colours[(a + b) % 2]);
  });
}
