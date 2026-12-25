// How a model of the original's is stood in the game: upright, on the ground, and as large as it is. The props all go
// through here, whatever draws them: PropModel, InstancedProps and propRig. (The workshop's set modules, the dragon, the
// figures and what they hold are put together in ways of their own.)
import * as THREE from 'three';
import { SADDLES } from '../horses';
import { UNIT } from '../scale';

/** Stands the model `name` upright (a file's heights grow downwards: rotation.x = π) in a holder of its own: its lowest point
 *  on the ground, and over the origin the middle of what it covers, or of a horse its saddle, so that a rider stands where
 *  the horse does. It is life size, as everything is beside a minifigure (scale.ts); a build of the catalogue's says how
 *  many metres there are to a unit of its models (game/data/builds.ts). */
export function standUpright(name: string, inner: THREE.Object3D, unit = UNIT): THREE.Group {
  inner.rotation.x = Math.PI;
  const holder = new THREE.Group().add(inner);
  const box = new THREE.Box3().setFromObject(holder);
  const middle = box.getCenter(new THREE.Vector3()), saddle = SADDLES[name];
  if (saddle) middle.set(saddle[0], 0, -saddle[1]);
  holder.scale.setScalar(unit);
  holder.position.set(-middle.x, -box.min.y, -middle.z).multiplyScalar(unit);
  return holder;
}
