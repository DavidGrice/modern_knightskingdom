// Where the player is within walls, as a map has it: a room of a building, the Sealed Crypt, the Endless Arena.
import { oblongPatch, roundPatch, type Built, type Land, type LandKind } from '@/lib/land';
import { memoFor, memoLast } from '@/lib/memo';
import type { ArenaEnvId } from '../arena';
import { FACE, GATE_AT, POOLS, TOWERS, WALL_STUDS, WALLS } from '../brickwork/arena';
import { STUD } from '../brickwork/floors';
import { standsAt } from '../data/buildables';
import { sizeOf } from '../data/dressing';
import { INTERIORS, pocketFor, WALLS_OUT } from '../data/interiors';
import { ARENA_ORIGIN } from '../data/worlds';
import type { DungeonLayout } from '../dungeon';
import type { PlacedBuilding } from '../types';
import { emptyMap, setPiece } from './pieces';

const wall = (x: number, z: number, halfX: number, halfZ: number, turn = 0): Built => ({ kind: 'wall', x, z, turn, halfX, halfZ });

/** half as thick as the walls of a room are, how wide its door is drawn, and how small a thing in it may be to be on its map (metres) */
const THIN = STUD / 2, DOOR = 1.4, SMALL = 0.7;

/** the inside of a building: its floor, the walls round it, the door in the one to the north, and what stands in it */
export const roomLand = memoFor((b: PlacedBuilding): Land => {
  const { halfX, halfZ, furniture } = INTERIORS[b.type], { x, z } = pocketFor(b.type, b.id), [outX, outZ] = [halfX + WALLS_OUT + THIN, halfZ + WALLS_OUT + THIN];
  return {
    beyond: 'none', trees: [], ways: [], patches: [oblongPatch('floor', x, z, outX, outZ)],
    built: [
      ...furniture.flatMap(({ what, x: right, z: back, y = 0, yaw: turn = 0 }): Built[] => {
        const [wide, high, deep] = sizeOf(what), stands = y < 0.2 && high > 0.2 && Math.max(wide, deep) >= SMALL;
        return stands ? [{ kind: 'brick', x: x + right, z: z + back, turn, halfX: wide / 2, halfZ: deep / 2 }] : [];
      }),
      wall(x, z - outZ, outX + THIN, THIN), wall(x, z + outZ, outX + THIN, THIN), wall(x - outX, z, THIN, outZ), wall(x + outX, z, THIN, outZ),
      { kind: 'gate', x, z: z - outZ, turn: 0, halfX: DOOR / 2, halfZ: THIN },
    ],
  };
});

/** the Crypt as it was laid out for this descent */
export const cryptLand = memoLast((layout: DungeonLayout | null): Land => {
  const on = emptyMap();
  for (const { x, z, rot } of layout?.walls ?? []) setPiece(on, layout!.wallStyle, standsAt({ x, z, rot, type: layout!.wallStyle }));
  return {
    beyond: 'none', trees: [], ways: [], built: on.built,
    patches: [
      ...(layout?.corridors ?? []).map(({ x0, x1, z0, z1 }) => oblongPatch('floor', (x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) / 2, Math.abs(z1 - z0) / 2)),
      ...(layout?.rooms ?? []).map(({ cx, cz, halfX, halfZ }) => oblongPatch('floor', cx, cz, halfX, halfZ)),
    ],
  };
});

/** what one stands on in the arena, whichever it is this time */
const RING_FLOOR: Record<ArenaEnvId, LandKind> = { earth: 'earth', water: 'water', snow: 'snow', lava: 'rock' };
export const arenaLand = memoLast((env: ArenaEnvId): Land => {
  const { x: ox, z: oz } = ARENA_ORIGIN, on = emptyMap(), [long, thick, round] = [WALL_STUDS.long, WALL_STUDS.thick, WALL_STUDS.tower].map((studs) => (studs / 2) * STUD);
  setPiece(on, 'gatehouse', standsAt({ x: ox + GATE_AT.x, z: oz + GATE_AT.z, rot: 0, type: 'gatehouse' }));
  return {
    beyond: 'none', trees: [], ways: [],
    patches: [
      roundPatch(RING_FLOOR[env], ox, oz, FACE + thick),
      ...(env === 'lava' ? POOLS.map(({ x, z, r }) => roundPatch('lava', ox + x, oz + z, r, 24)) : []),
    ],
    built: [
      ...WALLS.flat().map(({ x, z, yaw }) => wall(ox + x, oz + z, long, thick, yaw)),
      ...TOWERS.map(({ x, z, yaw }): Built => ({ kind: 'tower', x: ox + x, z: oz + z, turn: yaw, halfX: round, halfZ: round })),
      ...on.built,
    ],
  };
});
