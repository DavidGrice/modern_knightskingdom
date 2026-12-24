// Rounded shapes that look round.
//
// A model is made of flat facets. The original shades them into one another wherever they do not meet at a sharp edge, so
// that an arm, a helmet or a tower is round to the eye: it has the ways in which its corners are lit in its own model files.
// The converter that made ours left those out, and without them every facet shows. Here they are worked out again.
import * as THREE from 'three';
import { spotOf } from './corners';

/** Facets that meet at less than this belong to one rounded surface. (By this rule seven in eight of the corners of the
 *  original's models are lit from the very way its files say, to within three degrees.) */
const ROUND = Math.cos(THREE.MathUtils.degToRad(75));
/** and triangles that lie as good as level with one another are one facet, which counts once */
const LEVEL = 0.9999;

/** Shades a model so that it is round where it is meant to be. `geometries` are all its shapes, whose triangles have their
 *  corners to themselves: one surface may be in several of them, as the window in a round tower's wall wears a picture of
 *  its own. */
export function smooth(geometries: readonly THREE.BufferGeometry[]): void {
  /** by the place of a corner, which ways the facets face that meet there */
  const meeting = new Map<number, number[]>();
  const facets = geometries.map((geometry) => {
    const at = geometry.getAttribute('position'), ways = facing(at);
    for (let i = 0; i < at.count; i++) {
      const own = i - i % 3, spot = spotOf(at, i), others = meeting.get(spot);
      if (!others) meeting.set(spot, [ways[own], ways[own + 1], ways[own + 2]]);
      else if (!hasOneAlong(others, ways, own)) others.push(ways[own], ways[own + 1], ways[own + 2]);
    }
    return ways;
  });
  geometries.forEach((geometry, g) => {
    const at = geometry.getAttribute('position'), ways = facets[g], normal = new Float32Array(3 * at.count);
    for (let i = 0; i < at.count; i++) {
      const own = i - i % 3, others = meeting.get(spotOf(at, i))!;
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < others.length; k += 3) {
        if (cosine(others, k, ways, own) <= ROUND) continue;
        x += others[k]; y += others[k + 1]; z += others[k + 2];
      }
      const long = Math.hypot(x, y, z) || 1;
      normal[3 * i] = x / long; normal[3 * i + 1] = y / long; normal[3 * i + 2] = z / long;
    }
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  });
}

/** Ways to face, one behind the other: x, y and z of the first, of the second… */
type Ways = ArrayLike<number>;

/** of the angle between the way that begins at `i` in `a` and that at `k` in `b` */
const cosine = (a: Ways, i: number, b: Ways, k: number): number => a[i] * b[k] + a[i + 1] * b[k + 1] + a[i + 2] * b[k + 2];

/** whether `ways` has the one at `k` in `of` already, or one as good as that */
function hasOneAlong(ways: Ways, of: Ways, k: number): boolean {
  for (let i = 0; i < ways.length; i += 3) if (cosine(ways, i, of, k) >= LEVEL) return true;
  return false;
}

/** which way each triangle faces */
function facing(at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Float32Array {
  const way = new Float32Array(at.count), [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < at.count; i += 3) {
    a.fromBufferAttribute(at, i); b.fromBufferAttribute(at, i + 1); c.fromBufferAttribute(at, i + 2);
    c.sub(b).cross(a.sub(b)).normalize().toArray(way, i);
  }
  return way;
}
