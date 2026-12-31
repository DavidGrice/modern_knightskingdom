// What hangs in the great hall of the player's keep (brickwork/hallWalls.ts), for whoever stands before it and looks at it: the
// abilities window opens on its page, where the shield is laid and the pictures are poured.
import type * as THREE from 'three';
import { lookedAt, type HungId } from '../brickwork/hallWalls';
import { KEEP_INTERIOR } from '../data/world';
import { isWhole, type Mosaic } from '../mosaic/mosaic';
import { PICTURES } from '../mosaic/pictures';
import type { Target } from './types';

const labelOf = (id: HungId, mosaic: Mosaic): string => (
  id === 'shield' ? 'Lay your shield' : `${isWhole(mosaic, id) ? 'Look at' : 'Pour stones into'} ${PICTURES[id].name.replace(/^The /, 'the ')}`
);
/** `eye`: where the player's eyes are, in the world; `way`: where they look */
export function hungBefore({ mosaic }: { mosaic: Mosaic }, eye: THREE.Vector3Like, way: THREE.Vector3Like): Target | null {
  const id = lookedAt(mosaic, { x: eye.x - KEEP_INTERIOR.x, y: eye.y, z: eye.z - KEEP_INTERIOR.z }, way);
  return id && { id, kind: 'hung', duration: 0, actionable: true, label: labelOf(id, mosaic) };
}
