// Rounded shapes that look round.
//
// A model is made of flat facets. The original shades them into one another wherever they do not meet at a sharp edge, so
// that an arm or a helmet is round to the eye: it has the ways in which its corners are lit in its own model files. The
// converter that made ours left those out, and without them every facet shows. Here they are worked out again.
import * as THREE from 'three';
import { spotOf } from './corners';

/** Facets that meet at less than this belong to one rounded surface. (By this rule seven in eight of the corners of the
 *  original's models are lit from the very way its files say, to within three degrees.) */
const ROUND = Math.cos(THREE.MathUtils.degToRad(75));
/** and triangles that lie as good as level with one another are one facet, which counts once */
const LEVEL = 0.9999;

/** Shades `geometry`, whose triangles have their corners to themselves, so that it is round where it is meant to be. */
export function smooth(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position'), { count } = position;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const facing = Array.from({ length: count / 3 }, (_, triangle) => {
    [a, b, c].forEach((corner, k) => corner.fromBufferAttribute(position, 3 * triangle + k));
    return new THREE.Vector3().crossVectors(c.sub(b), a.sub(b)).normalize();
  });
  /** by the place of a corner, which ways the facets face that meet there */
  const meeting = new Map<number, THREE.Vector3[]>();
  for (let i = 0; i < count; i++) {
    const spot = spotOf(position, i), way = facing[Math.floor(i / 3)], others = meeting.get(spot);
    if (!others) meeting.set(spot, [way]);
    else if (others.every((other) => other.dot(way) < LEVEL)) others.push(way);
  }
  const normal = new THREE.BufferAttribute(new Float32Array(3 * count), 3), sum = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const way = facing[Math.floor(i / 3)];
    sum.set(0, 0, 0);
    for (const other of meeting.get(spotOf(position, i))!) if (other.dot(way) > ROUND) sum.add(other);
    normal.setXYZ(i, ...sum.normalize().toArray());
  }
  geometry.setAttribute('normal', normal);
}
