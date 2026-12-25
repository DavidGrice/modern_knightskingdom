// A piece of the catalogue put together: the original's models it is built of (data/builds.ts), each where it belongs.
import * as THREE from 'three';
import { fold } from '@/lib/fold';
import { modelName } from '@/lib/modelName';
import { standUpright } from '@/lib/obj/standUpright';
import { painted } from '@/lib/paint';
import { layOut, type Build } from './data/builds';
import { urlOf } from './data/modelSizes';

const UP = new THREE.Vector3(0, 1, 0);

/** where the models of a build are, one after the other: as `putTogether` wants them */
export const modelsOf = ({ of }: Build): string[] => of.map(({ what }) => urlOf(what));

/** The build as it stands in the game, on the ground and over the origin, of copies of its `models`. */
export function putTogether(build: Build, models: readonly THREE.Object3D[]): THREE.Group {
  const piece = new THREE.Group();
  for (const [i, { what, x, y, z, yaw, colour }] of layOut(build).bricks.entries()) {
    const copy = models[i].clone(true), brick = standUpright(modelName(urlOf(what)), colour ? painted(copy, new THREE.Color(colour)) : copy, build.unit);
    brick.rotation.y = yaw;
    brick.position.applyAxisAngle(UP, yaw).add({ x, y, z });
    piece.add(brick);
  }
  return fold(piece);
}
