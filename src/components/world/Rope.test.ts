import { createElement as h } from 'react';
import { InstancedMesh, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { mountScene } from '@/testing/scene';
import { begin } from '@/testing/session';
import Rope, { sagOf } from './Rope';

/** a rope of 4 m from (0, 1, 0) to (far, 1, 0), after a frame: where its pieces begin, and whether it is to be seen */
async function hangs(far: number, floor = -9, seen = true) {
  begin();
  const stage = await mountScene(h(Rope, { long: 4, floor: () => floor, ends: (from: Vector3, to: Vector3) => { from.set(0, 1, 0); to.set(far, 1, 0); return seen; } }));
  await stage.frames(1);
  let mesh!: InstancedMesh;
  stage.scene.traverse((o) => { if (o instanceof InstancedMesh) mesh = o; });
  const all = new Matrix4(), pieces = Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, all);
    return { from: new Vector3().applyMatrix4(all), to: new Vector3(0, 1, 0).applyMatrix4(all) };
  });
  const { visible } = mesh;
  await stage.unmount();
  return { pieces, visible };
}

describe('a rope', () => {
  it('goes from end to end without a gap, and hangs between them', async () => {
    const { pieces } = await hangs(3);
    expect(pieces[0].from.distanceTo(new Vector3(0, 1, 0))).toBeCloseTo(0);
    expect(pieces.at(-1)!.to.distanceTo(new Vector3(3, 1, 0))).toBeCloseTo(0);
    pieces.slice(1).forEach(({ from }, i) => expect(from.distanceTo(pieces[i].to)).toBeCloseTo(0));
    expect(Math.min(...pieces.map(({ from }) => from.y))).toBeCloseTo(1 - sagOf(4, 3));
  });

  it('is about as long as it is, however near its ends are', () => {
    for (const apart of [0.5, 2, 3, 3.9]) {
      const sag = sagOf(4, apart), at = (t: number) => [apart * t, 4 * sag * t * (1 - t)];
      let long = 0;
      for (let i = 0; i < 40; i++) { const [a, b] = at(i / 40), [c, d] = at((i + 1) / 40); long += Math.hypot(c - a, d - b); }
      expect(Math.abs(long - 4), `${apart} m apart`).toBeLessThan(0.6);
    }
  });

  it('is taut when they are too far apart, and lies on the ground where it would hang into it', async () => {
    expect((await hangs(6)).pieces.every(({ from }) => Math.abs(from.y - 1) < 1e-6)).toBe(true);
    const { pieces } = await hangs(1, 0);
    expect(Math.min(...pieces.map(({ from }) => from.y))).toBeCloseTo(0.016, 2);
  });

  it('is not seen when there is none', async () => {
    expect((await hangs(3, 0, false)).visible).toBe(false);
  });
});
