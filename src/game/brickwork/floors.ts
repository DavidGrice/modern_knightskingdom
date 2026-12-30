// The floors of places that the game makes itself, laid of the original's loose bricks: the flags of the Crypt, the floor of
// the arena, the sand of Storm's ring. The top of each is at 0, and it is told about the middle of its place.
//
// Those places are told in metres, and need begin and end at no whole stud: a stud is laid where the middle of it is inside.
import { memoFor } from '@/lib/memo';
import { mulberry32 } from '@/lib/rng';
import { UNIT } from '@/lib/scale';
import { PLATE_UNITS, STUD_UNITS, type Brick } from '../data/builds';
import type { DungeonLayout, DungeonRoom } from '../dungeon';
import { lay, small, TILES, type Area, type Box } from './lay';

/** how wide a stud is, and how high a plate, in metres */
export const STUD = STUD_UNITS * UNIT, PLATE = PLATE_UNITS * UNIT;
export type Colours = readonly string[];

/** a rectangle, in metres */
export interface Plot { x0: number; z0: number; x1: number; z1: number }
const areaOf = ({ x0, z0, x1, z1 }: Plot): Area => {
  const [x, z] = [x0, z0].map((from) => Math.floor(from / STUD));
  return { x, z, w: Math.ceil(x1 / STUD) - x, d: Math.ceil(z1 / STUD) - z };
};

/** The rooms of the Crypt, each with its place in `rooms`, and what leads from one to another. */
export const plotsOf = memoFor(({ origin, rooms, corridors }: DungeonLayout) => {
  const about = ({ x0, z0, x1, z1 }: Plot): Plot => ({ x0: x0 - origin.x, z0: z0 - origin.z, x1: x1 - origin.x, z1: z1 - origin.z });
  return {
    rooms: rooms.map(({ cx, cz, halfX, halfZ }) => about({ x0: cx - halfX, z0: cz - halfZ, x1: cx + halfX, z1: cz + halfZ })),
    corridors: corridors.map(about),
  };
});

/** The flags of a room tell a little of what is to be done in it: earth where one comes in, grey where there is a fight, a hint
 *  of gold about a relic, of ice about a captive, and red where it is to the death. */
const FLAGS: Readonly<Record<DungeonRoom['objective'] | 'boss', Colours>> = {
  none: ['#6b5a3a', '#756443', '#5f5033'],
  combat: ['#3f3f45', '#48484f', '#37373c'],
  retrieve: ['#4a4530', '#575138', '#403c29'],
  escort: ['#3a4550', '#43505d', '#323c46'],
  survive: ['#4a3030', '#573838', '#402929'],
  boss: ['#5a2e2e', '#673636', '#4e2727'],
};

/** All of the Crypt's floor: flags two studs wide, and smaller ones where those do not fit. */
export const cryptFloor = memoFor((layout: DungeonLayout): Brick[] => {
  const flags = small(TILES, 4).filter(({ w, d }) => Math.max(w, d) <= 2), rnd = mulberry32(layout.seed), { rooms, corridors } = plotsOf(layout);
  const pave = (plot: Plot, colours: Colours) => {
    const isIn = (at: number, from: number, to: number) => (at + 0.5) * STUD >= from && (at + 0.5) * STUD < to;
    return lay(flags, areaOf(plot), -1, colours, rnd, (x, z) => isIn(x, plot.x0, plot.x1) && isIn(z, plot.z0, plot.z1));
  };
  return [
    ...rooms.flatMap((plot, i) => pave(plot, FLAGS[layout.rooms[i].isBoss ? 'boss' : layout.rooms[i].objective])),
    ...corridors.flatMap((plot) => pave(plot, FLAGS.combat)),
  ];
});

/** how far the middle of a stud is from a spot, in metres */
export const farFrom = (x: number, z: number, at = { x: 0, z: 0 }): number => Math.hypot((x + 0.5) * STUD - at.x, (z + 0.5) * STUD - at.z);

/** A round floor of what is in a box, `radius` metres from its middle to its edge; `where`: of which of its studs, if not of all. */
export function roundFloor(from: Box, radius: number, colours: Colours, where: (x: number, z: number) => boolean = () => true): Brick[] {
  const area = areaOf({ x0: -radius, z0: -radius, x1: radius, z1: radius });
  return lay(from, area, -1, colours, mulberry32(7), (x, z) => farFrom(x, z) < radius && where(x, z));
}
