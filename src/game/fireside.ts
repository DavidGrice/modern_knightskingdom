// The places round a fire in the evening. Everybody who lives there has one to himself: two who shared one would push each
// other round the fire all evening (nav/steering.ts keeps people apart).
import { sizeFor } from './data/buildables';
import { groundYIn } from './ground';
import { frameOf } from './playerPhysics/body';
import { roomFor } from './solidGeometry';
import { solidsBy, standingSolids } from './solids';
import type { GameState } from './store/gameStore';
import { inWorld, type PlacedBuilding, type Villager } from './types';
import { waterAt } from './waterworks';

/** how far from the fire's edge they stand, and how much farther out the second ring is (metres) */
const OFF_IT = 0.8, BEHIND = 1.3;
/** The places of a ring in the order they are taken, in eighths of the way round: across from one another first, so that a few
 *  sit all round the fire. */
const EIGHTHS = [0, 4, 2, 6, 1, 5, 3, 7];

/** whether there is room for somebody to stand at a spot, on dry ground */
export function isRoomAt(world: string | null, x: number, z: number): boolean {
  const { r, step, tall } = frameOf(false), foot = groundYIn(world, x, z);
  return !waterAt(x, z, 0.6) && roomFor(solidsBy(world, x, z), standingSolids(world), x, z, { r, low: foot + step, high: foot + tall });
}

/** the places round a fire that have room for somebody, one after the other */
export function* placesRound(world: string | null, fire: Pick<PlacedBuilding, 'type' | 'rot' | 'x' | 'z'>): Generator<{ x: number; z: number }> {
  const near = Math.max(...sizeFor(fire.type, fire.rot)) / 2 + OFF_IT;
  for (const ring of [near, near + BEHIND]) {
    for (const eighth of EIGHTHS) {
      const x = fire.x + Math.cos(eighth * Math.PI / 4) * ring, z = fire.z + Math.sin(eighth * Math.PI / 4) * ring;
      if (isRoomAt(world, x, z)) yield { x, z };
    }
  }
}

/** Somebody's own place by a fire where they live: always the same as long as nothing is put in it and nobody moves in or
 *  away. Null if there is no room for them. */
export function seatByFire(v: Pick<Villager, 'id' | 'world'>, fire: PlacedBuilding, { villagers }: Pick<GameState, 'villagers'>): { x: number; z: number } | null {
  const world = v.world ?? null;
  let before = Math.max(0, villagers.filter((o) => o.job !== 'defender' && inWorld(o, world)).findIndex((o) => o.id === v.id));
  for (const place of placesRound(world, fire)) if (before-- === 0) return place;
  return null;
}
