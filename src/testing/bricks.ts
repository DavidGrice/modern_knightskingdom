// What a test asks of a place that is laid of bricks (game/brickwork/): whether they could be laid so, and where one gets to.
import type { Area } from '@/game/brickwork/lay';
import type { Brick } from '@/game/data/builds';
import { measured } from '@/game/data/modelSizes';
import { frameOf } from '@/game/playerPhysics/body';
import { FOOTING } from '@/game/playerPhysics/floor';
import { roomFor, topUnder, within, type Solid } from '@/game/solidGeometry';
import { UNIT } from '@/lib/scale';

/** the room a brick takes: studs, plates, studs */
export interface Room { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
export const takes = ({ what, at: [x, up, z], turn = 0 }: Brick): Room => {
  const [a, h, b] = measured(what), [w, d] = turn % 2 ? [b, a] : [a, b];
  return { x0: x - w / 16, x1: x + w / 16, y0: up, y1: up + h / 3.2, z0: z - d / 16, z1: z + d / 16 };
};
const say = ({ what, at }: Brick): string => `${what} at ${at.join(' ')}`;

/** by how much two may reach into each other, for they are measured to a tenth of a unit */
const HAIR = 0.06;
const across = (a: Room, b: Room): boolean => a.x0 < b.x1 - HAIR && b.x0 < a.x1 - HAIR && a.z0 < b.z1 - HAIR && b.z0 < a.z1 - HAIR;

/** calls `each` with any two that are over, under or in one another */
function pairs(rooms: readonly Room[], each: (a: number, b: number) => void): void {
  const cells = new Map<string, number[]>(), SIDE = 8;
  rooms.forEach((room, i) => {
    const met = new Set<number>();
    for (let x = Math.floor(room.x0 / SIDE); x * SIDE < room.x1; x++) {
      for (let z = Math.floor(room.z0 / SIDE); z * SIDE < room.z1; z++) {
        const key = `${x} ${z}`, there = cells.get(key);
        for (const other of there ?? []) if (!met.has(other) && across(room, rooms[other])) { met.add(other); each(other, i); }
        if (there) there.push(i); else cells.set(key, [i]);
      }
    }
  });
}

/** the bricks that are in one another */
export function clashes(bricks: readonly Brick[]): string[] {
  const rooms = bricks.map(takes), found: string[] = [];
  pairs(rooms, (a, b) => {
    if (rooms[a].y0 < rooms[b].y1 - HAIR && rooms[b].y0 < rooms[a].y1 - HAIR) found.push(`${say(bricks[a])} / ${say(bricks[b])}`);
  });
  return found;
}

/** The bricks that nothing holds: they neither stand on the ground (what lies no higher than half a plate does, and whatever
 *  `rests` says) nor are they over or under one that is held. */
export function falling(bricks: readonly Brick[], rests: (brick: Brick, room: Room) => boolean = () => false): string[] {
  const rooms = bricks.map(takes), touch = rooms.map((): number[] => []);
  pairs(rooms, (a, b) => {
    if (Math.min(Math.abs(rooms[a].y1 - rooms[b].y0), Math.abs(rooms[b].y1 - rooms[a].y0)) < 0.1) { touch[a].push(b); touch[b].push(a); }
  });
  const held = new Set(rooms.flatMap((room, i) => (room.y0 <= 0.5 || rests(bricks[i], room) ? [i] : [])));
  for (const i of held) for (const other of touch[i]) held.add(other);
  return bricks.flatMap((brick, i) => (held.has(i) ? [] : [say(brick)]));
}

const STUD = 8 * UNIT, WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Where whoever walks among `solids` gets to from a stud of `area`, without a jump: gives back how high they stand on a stud
 *  of it (metres), or undefined if they never do. `ground`: how high that is, or null where there is none. */
export function walkFrom(
  solids: readonly Solid[], area: Area, from: { x: number; z: number }, ground: (x: number, z: number) => number | null = () => 0,
): (x: number, z: number) => number | undefined {
  const { r, tall, step } = frameOf(false), PATCH = 16, near = new Map<number, Solid[]>();
  const nth = (x: number, z: number) => (Math.floor(z) - area.z) * area.w + Math.floor(x) - area.x;
  const stands = new Map([[nth(from.x, from.z), ground(from.x, from.z) ?? 0]]);
  for (const [at, y] of stands) {
    const col = at % area.w, row = (at - col) / area.w;
    for (const [i, k] of WAYS) {
      const c = col + i, w = row + k, to = w * area.w + c;
      if (c < 0 || w < 0 || c >= area.w || w >= area.d || stands.has(to)) continue;
      const key = Math.floor(w / PATCH) * 1e4 + Math.floor(c / PATCH), x = (area.x + c + 0.5) * STUD, z = (area.z + w + 0.5) * STUD;
      let some = near.get(key);
      if (!some) near.set(key, some = within(solids, x, z, PATCH * STUD * 1.5));
      const up = Math.max(ground(area.x + c, area.z + w) ?? -Infinity, topUnder(some, x, z, FOOTING, y + step));
      if (up > -Infinity && up <= y + step && roomFor(some, [], x, z, { r, low: up + step, high: up + tall })) stands.set(to, up);
    }
  }
  return (x, z) => stands.get(nth(x, z));
}
