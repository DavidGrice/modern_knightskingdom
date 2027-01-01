// The rooms inside buildings (data/interiors.ts), laid of the original's loose bricks: a floor, four walls with a door in the
// one to the north, and a ceiling of boards on beams. What stands in a room is no part of this.
import { memoEach } from '@/lib/memo';
import { hashId, mulberry32 } from '@/lib/rng';
import type { Brick } from '../data/builds';
import { INTERIORS, WALLS_OUT } from '../data/interiors';
import { BLUE, board, lay as set, post, RED, STONE, upTo, WOOD } from '../data/laying';
import { townHouse, TOWN_HOUSES } from '../data/townBuilds';
import { PLATE, STUD, type Colours } from './floors';
import { flagsRound, isOpen, PANE, WINDOWS, type Window } from './hall';
import { BRICK, BRICKS, lay, moved, small, TILES, type Area } from './lay';

interface Style {
  /** boards that run from the door inward, or square flags in two colours, or one that is laid elsewhere */
  floor: { boards: Colours } | { flags: readonly [string, string] } | { laid: () => Brick[] };
  /** the colours of a course of the walls, counted from the floor */
  walls: (course: number) => Colours;
  ceiling: Colours;
  beams: string;
  /** how many studs one beam is from the next, how many it is thick, and how many courses high */
  span?: { every: number; thick: number; high: number };
  /** openings in its walls, an arch over each. What is seen in them is no part of this */
  windows?: readonly Window[];
  /** how many studs wide its door is, 2 if nothing is said; a room whose door is among its furniture has none here */
  door?: 2 | 4 | null;
}

const DARK = ['#6f6f6f', '#66666a'], DAUB = ['#e0cd98', '#d9c48c', '#e6d5a4'], OLD = ['#6f6a63', '#7a756c', '#645f58'];
const onStone = (above: Colours, courses = 2) => (course: number): Colours => (course < courses ? STONE : above);

/** what goes over a doorway, by how many studs wide that is: it lies on a post to either side */
const ARCHES = { 2: 'arches/04_l618200', 4: 'arches/10_l330700', 6: 'arches/12_l330800' } as const;
/** how many courses high the posts are; an arch is two more */
const POSTS = 3;

/** each as its building is from outside (data/farmBuilds.ts), or as becomes what it is for */
const STYLES: Readonly<Record<string, Style>> = {
  keep: {
    floor: { laid: () => flagsRound('keep') }, walls: (course) => (course < 2 ? DARK : course === 18 ? [BLUE] : course === 19 ? [RED] : STONE),
    ceiling: WOOD, beams: WOOD[2], span: { every: 20, thick: 2, high: 2 }, windows: WINDOWS, door: 4,
  },
  stable: { floor: { boards: WOOD }, walls: onStone(WOOD), ceiling: WOOD, beams: WOOD[2] },
  hut: { floor: { boards: WOOD }, walls: onStone(DAUB), ceiling: ['#cfa73a', '#c59b30'], beams: WOOD[2] },
  cottage: { floor: { boards: WOOD }, walls: onStone(['#e6d5a4', '#dcc68c']), ceiling: WOOD, beams: WOOD[2] },
  stone_cottage: { floor: { flags: ['#8f8f8f', '#a3a29a'] }, walls: onStone(['#b9b4a6', '#c4bfb1', '#a9a497']), ceiling: WOOD, beams: WOOD[2] },
  harbor_house: { floor: { boards: WOOD }, walls: onStone(['#8a8f88', '#7d837c'], 3), ceiling: WOOD, beams: WOOD[2] },
  watermill: { floor: { boards: WOOD }, walls: onStone(['#d9c9a3', '#cfbd94'], 3), ceiling: WOOD, beams: WOOD[2] },
  ...Object.fromEntries(Object.keys(TOWN_HOUSES).map((color): [string, Style] => [townHouse(color), { floor: { boards: WOOD }, walls: onStone(['#efe6cf', '#e4d9bf'], 3), ceiling: WOOD, beams: WOOD[2] }])),
  tavern: { floor: { boards: WOOD }, walls: onStone(DAUB, 3), ceiling: WOOD, beams: WOOD[2] },
  infirmary: { floor: { boards: WOOD }, walls: onStone(['#e8e4d8', '#dfdacb']), ceiling: WOOD, beams: WOOD[2] },
  windmill: { floor: { boards: WOOD }, walls: onStone(WOOD, 4), ceiling: WOOD, beams: WOOD[2] },
  great_church: { floor: { flags: ['#cfcabb', '#8f8f8f'] }, walls: onStone(['#cfcabb', '#c4bfb1', '#d8d3c5']), ceiling: WOOD, beams: WOOD[2] },
  chapel: { floor: { flags: ['#b9b4a6', '#8f8f8f'] }, walls: onStone(['#b9b4a6', '#c4bfb1', '#aea99b']), ceiling: WOOD, beams: WOOD[2] },
  storehouse: { floor: { boards: WOOD }, walls: onStone(WOOD), ceiling: WOOD, beams: WOOD[2] },
  'oc6094-2': { floor: { flags: ['#5f5b55', '#6a655e'] }, walls: () => OLD, ceiling: OLD, beams: OLD[2], door: null },
  c6_jail: { floor: { flags: ['#5f5b55', '#6a655e'] }, walls: () => OLD, ceiling: WOOD, beams: WOOD[2] },
  oc6094b5: { floor: { flags: ['#5f5b55', '#6a655e'] }, walls: (course) => (course ? STONE : DARK), ceiling: WOOD, beams: WOOD[2] },
  tower: { floor: { boards: WOOD }, walls: (course) => (course ? STONE : DARK), ceiling: WOOD, beams: WOOD[2] },
  oc6098b3: { floor: { flags: ['#a3a29a', BLUE] }, walls: (course) => (course === 0 ? DARK : course === 5 ? ['#c9a227'] : STONE), ceiling: STONE, beams: DARK[0] },
};

const SPAN = { every: 5, thick: 1, high: 1 };
/** how high its ceiling is over the undersides of its beams, in plates */
export const beamsOf = (type: string): number => (STYLES[type].span ?? SPAN).high * BRICK;

/** The room of a building of `type`, about its middle, the top of its floor at 0. Its walls and its ceiling are where
 *  data/interiors.ts says, which need be at no whole stud: whatever is laid beyond that is behind them. */
export const roomOf = memoEach((type: string): Brick[] => {
  const { halfX, halfZ, height } = INTERIORS[type], { floor, walls, ceiling, beams, span: { every, thick, high } = SPAN, windows = [], door = 2 } = STYLES[type], rnd = mulberry32(hashId(type));
  const [x, z] = [halfX, halfZ].map((half) => (half + WALLS_OUT) / STUD), top = height / PLATE;
  const [w, d] = [x, z].map((far) => 2 * Math.ceil(far)), courses = Math.ceil(top / BRICK - 1e-9) + high;
  const all: Area = { x: -w / 2 - 1, z: -d / 2 - 1, w: w + 2, d: d + 2 };

  const row = small(BRICKS, 8, 1), planks = small(TILES, 8, 1);
  const wall = (area: Area, side?: Window['side'], inDoorway: (at: number, course: number) => boolean = () => false): Brick[] => {
    const its = windows.filter((window) => window.side === side), along = side === 'north' ? 1 : 0;
    return [
      ...upTo(courses).flatMap((i) => lay(row, area, i * BRICK, walls(i), rnd, (...at) => !inDoorway(at[0], i) && !its.some((window) => isOpen(window, at[1 - along], i)), i % 2 === 1)),
      ...its.map(({ at, low }) => set(ARCHES[6], along ? at - PANE.half - 1 : 0, (low + PANE.high) * BRICK, along ? 0 : at - PANE.half - 1, STONE[2], along)),
    ];
  };
  const boards = (up: number, colours: Colours): Brick[] => (
    upTo(all.w).map((i) => lay(planks, { ...all, x: all.x + i, w: 1 }, up, colours, rnd, undefined, i % 2 === 1)).flat()
  );
  const half = door ? door / 2 + 1 : 0;
  return [
    ...('laid' in floor ? floor.laid() : 'boards' in floor ? boards(-1, floor.boards) : flags(all, -1, floor.flags)),
    ...moved(wall({ x: 0, z: all.z + 1, w: 1, d }, 'west'), -x - 1, 0, 0), ...moved(wall({ x: 0, z: all.z + 1, w: 1, d }, 'east'), x, 0, 0),
    ...moved(wall({ x: all.x, z: 0, w: all.w, d: 1 }), 0, 0, z),
    ...moved(wall({ x: all.x, z: 0, w: all.w, d: 1 }, 'north', (at, course) => Math.abs(at + 0.5) < half && course < POSTS + 2), 0, 0, -z - 1),
    ...(door ? moved([
      ...[-half, half - 1].flatMap((side) => post(side, 0, 0, POSTS, WOOD[2])),
      set(ARCHES[door], -half, POSTS * BRICK, 0, WOOD[2], 1), ...upTo(door).map((i) => board(i - door / 2, 0, -1, WOOD[i % 2])),
    ], 0, 0, -z - 1) : []),
    // the ceiling: beams across, their undersides as high as the room is, and boards on them
    ...upTo(Math.floor(d / every) + 1).flatMap((i) => upTo(high).flatMap((course) => (
      moved(lay(small(BRICKS, 8 * thick, thick), { x: all.x, z: 0, w: all.w, d: thick }, course * BRICK, [beams], rnd, undefined, course % 2 === 1), 0, top, (i - Math.floor(d / every) / 2) * every - thick / 2)
    ))),
    ...moved(boards(0, ceiling), 0, top + high * BRICK, 0),
  ];
});

/** square flags, two studs wide, in turns of two colours */
function flags({ x, z, w, d }: Area, up: number, colours: readonly [string, string]): Brick[] {
  return upTo(Math.ceil(w / 2) * Math.ceil(d / 2)).map((i) => {
    const [a, b] = [i % Math.ceil(w / 2), Math.floor(i / Math.ceil(w / 2))];
    return set('tiles/10_l306800', x + 2 * a, up, z + 2 * b, colours[(a + b) % 2]);
  });
}
