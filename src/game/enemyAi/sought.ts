// Where the foes of a world look for the player. That is where they stand, but not while they are in the room of a building:
// a room lies in a corner of the map, far from its building and with walls that nothing out there knows of
// (data/interiors.ts), so whoever went for the player himself ran off to that corner, and through the wall. They look for
// them at the door then, where the player comes out again, and wait there for as long as it takes.
import { memoLast } from '@/lib/memo';
import { groundYIn } from '../ground';
import { playerState } from '../playerState';
import type { Solid } from '../solidGeometry';
import { solidsIn } from '../solids';
import { useGameStore } from '../store/gameStore';
import type { PlacedBuilding } from '../types';
import { wayOut } from '../wayOut';

/** where they look, and whether the player is indoors there: then nobody out here can strike them */
export interface Sought { readonly x: number; readonly y: number; readonly z: number; readonly isIndoors: boolean }

/** (asked by every foe in every frame) */
const atTheDoor = memoLast((b: PlacedBuilding, solids: readonly Solid[]): Sought => {
  const { x, z } = wayOut(b, solids);
  return { x, y: groundYIn(b.world ?? null, x, z), z, isIndoors: true };
});

export function sought(): Sought {
  const { interior, buildings, destination } = useGameStore.getState(), of = interior && buildings.find((b) => b.id === interior);
  if (of) return atTheDoor(of, solidsIn(destination));
  const { x, y, z } = playerState;
  return { x, y, z, isIndoors: false };
}
