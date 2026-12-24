import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { smooth } from './smooth';

type Corner = readonly [x: number, y: number, z: number];
/** flat faces, each a fan of triangles from its first corner, as the files have them */
function shape(...loops: readonly (readonly Corner[])[]): THREE.BufferGeometry {
  const corners = loops.flatMap((loop) => loop.slice(2).flatMap((c, i) => [loop[0], loop[i + 1], c])).flat();
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
}
/** a post of `sides` sides that tapers towards its foot, and its top */
function post(sides: number): Corner[][] {
  const at = (i: number, high: number, wide: number): Corner => {
    const turn = 2 * Math.PI * (i % sides) / sides;
    return [wide * Math.cos(turn), high, wide * Math.sin(turn)];
  };
  const ring = Array.from({ length: sides }, (_, i) => i);
  return [
    ...ring.map((i) => [at(i, 10, 4), at(i + 1, 10, 4), at(i + 1, 0, 3), at(i, 0, 3)]),
    ring.map((i) => at(sides - i, 10, 4)),
  ];
}
interface LitFrom { corner: THREE.Vector3; way: THREE.Vector3 }
const litFrom = (geometry: THREE.BufferGeometry): LitFrom[] => {
  const { position, normal } = geometry.attributes;
  return Array.from({ length: position.count }, (_, i) => ({
    corner: new THREE.Vector3().fromBufferAttribute(position, i), way: new THREE.Vector3().fromBufferAttribute(normal, i),
  }));
};

describe('smooth', () => {
  it('lights a post of sixteen sides as a round one, whichever way each side was cut in two, and its top as a flat one', () => {
    const geometry = shape(...post(16)), sides = 16 * 6;
    smooth([geometry]);
    const lit = litFrom(geometry);
    for (const { corner, way } of lit.slice(0, sides)) {
      // straight out from its middle where the corner is, and a little down as the sides slope
      expect(way.length()).toBeCloseTo(1, 6);
      expect(new THREE.Vector3(way.x, 0, way.z).angleTo(new THREE.Vector3(corner.x, 0, corner.z))).toBeLessThan(1e-3);
      expect(way.y).toBeLessThan(0);
    }
    for (const { way } of lit.slice(sides)) expect(way.toArray().map((n) => Math.round(n * 1e6) / 1e6 + 0)).toEqual([0, 1, 0]);
  });

  it('lights a round thing as one, though its sides are in several shapes: a tower has its windows in one of their own', () => {
    const sides = post(16), whole = shape(...sides), windows = shape(...sides.filter((_, i) => i % 3 === 0)), wall = shape(...sides.filter((_, i) => i % 3));
    smooth([whole]);
    smooth([windows, wall]);
    const [wanted, found] = [[whole], [windows, wall]].map((shapes) => shapes.flatMap(litFrom)
      .map(({ corner, way }) => [corner, way].map((v) => v.toArray().map((n) => (n + 0).toFixed(5))).join(' ')).sort());
    expect(found).toEqual(wanted);
  });

  it('leaves every edge of a box sharp', () => {
    const geometry = shape(...post(4)), flat = shape(...post(4));
    smooth([geometry]);
    flat.computeVertexNormals();
    const [ways, meant] = [geometry, flat].map((g) => litFrom(g).map(({ way }) => way));
    ways.forEach((way, i) => expect(way.distanceTo(meant[i])).toBeLessThan(1e-6));
  });

  it('knows nothing to do with a facet that is none', () => {
    const geometry = shape([[0, 0, 0], [0, 0, 0], [1, 0, 0]]);
    smooth([geometry]);
    expect([...geometry.getAttribute('normal').array]).toEqual(Array(9).fill(0));
  });
});
