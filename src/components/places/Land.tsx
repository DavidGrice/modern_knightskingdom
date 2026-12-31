'use client';
// The ground of the game's own places: land in grass, worked out from how high it is at a spot, and what is laid over it.
// A place puts what people stand on into its group "ground" (what else it draws is none).
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { GRASS } from '../world/grass';

/** the ground that the picture of grass covers once (metres) */
const PICTURE = 70;

/** A square of land, `half` metres from its middle to its sides, of cells `fine` metres wide: how high it is at a spot says
 *  `heightAt`. `where`: which cells of it there are, each told by its north-west corner. */
export function Land({ half, fine, heightAt, where }: {
  half: number; fine: number; heightAt: (x: number, z: number) => number; where?: (x: number, z: number) => boolean;
}) {
  const land = useMemo(() => {
    const n = Math.round(2 * half / fine), g = new THREE.PlaneGeometry(2 * half, 2 * half, n, n).rotateX(-Math.PI / 2);
    const at = g.getAttribute('position'), picture = g.getAttribute('uv');
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), z = at.getZ(i);
      at.setY(i, heightAt(x, z));
      picture.setXY(i, x / PICTURE, -z / PICTURE);
    }
    g.computeVertexNormals(); // (of all of it, so that no seam is seen where it is drawn in two parts)
    if (where) {
      const corners = g.getIndex()!, kept: number[] = [];
      for (let cell = 0; cell < n * n; cell++) {
        if (where((cell % n) * fine - half, Math.floor(cell / n) * fine - half)) for (let k = 0; k < 6; k++) kept.push(corners.getX(cell * 6 + k));
      }
      g.setIndex(kept);
    }
    g.computeBoundingSphere();
    return g;
  }, [half, fine, heightAt, where]);
  useEffect(() => () => land.dispose(), [land]);
  return <mesh geometry={land} material={GRASS} receiveShadow castShadow />;
}

/** how far the meadow goes on past a place's own land (metres): farther than the haze lets anybody see */
const SEEN = 3200;

/** The meadow all round a place's land, which ends `half` metres from its middle, level with the edge of that (`y`), and goes on
 *  `to` so far: to the edge of its square in the realm, where the open country begins (that is ground, then), or else past
 *  where anybody gets or sees. */
export function Plain({ half, y, to = half + SEEN }: { half: number; y: number; to?: number }) {
  const plain = useMemo(() => {
    const far = to, corners: number[] = [], picture: number[] = [];
    for (const [x0, z0, x1, z1] of [[-far, -far, far, -half], [-far, half, far, far], [-far, -half, -half, half], [half, -half, far, half]]) {
      for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) { corners.push(x, y, z); picture.push(x / PICTURE, -z / PICTURE); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(corners.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    return g.setAttribute('uv', new THREE.Float32BufferAttribute(picture, 2));
  }, [half, y, to]);
  useEffect(() => () => plain.dispose(), [plain]);
  return <mesh geometry={plain} material={GRASS} />;
}

/** rectangles of level ground, and how high each lies (metres) */
export type Level = { x0: number; z0: number; x1: number; z1: number; y: number };

/** what is laid level over the land, as people stand on it: nobody sees this, but the bricks it is laid of */
export function Levels({ of }: { of: readonly Level[] }) {
  const levels = useMemo(() => {
    const corners = of.flatMap(({ x0, z0, x1, z1, y }) => [x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0]);
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  }, [of]);
  useEffect(() => () => levels.dispose(), [levels]);
  return <mesh geometry={levels} visible={false} />;
}
