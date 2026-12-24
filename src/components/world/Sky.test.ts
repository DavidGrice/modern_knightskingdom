import { createElement, Fragment } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SKIES, type SkyId } from '@/game/data/skies';
import { worldEnv } from '@/game/env';
import { mountScene } from '@/testing/scene';
import { atTheBack, GameSky, HORIZON, veiled } from './Sky';

/** the player's camera, to be moved about */
let camera!: THREE.Camera;
function Eye() {
  camera = useThree((s) => s.camera);
  return null;
}

beforeEach(() => { vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => new THREE.Texture()); });
afterEach(() => { vi.restoreAllMocks(); Object.assign(worldEnv, { rain: 0, mist: 0 }); });

async function sky(variant?: SkyId) {
  const mounted = await mountScene(createElement(Fragment, {}, createElement(GameSky, { variant }), createElement(Eye)));
  const box = mounted.scene.children.find((o) => (o as THREE.Mesh).isMesh) as THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>;
  const stars = mounted.scene.children.find((o) => (o as THREE.Points).isPoints) as THREE.Points<THREE.BufferGeometry, THREE.Material>;
  return { ...mounted, box, stars };
}

describe('the sky', () => {
  it('is at the very back, whatever is drawn: its shaders say so, and it leaves no depth behind it', async () => {
    for (const { vertexShader } of [THREE.ShaderLib.basic, THREE.ShaderLib.points]) {
      const shader = { vertexShader };
      atTheBack(shader);
      // after three has worked out where a corner is, and never moved again after that
      expect(shader.vertexShader.match(/#include <project_vertex>\s+gl_Position\.z = gl_Position\.w;/g)).toHaveLength(1);
      expect(shader.vertexShader.split('gl_Position.z = gl_Position.w;')[1]).not.toMatch(/gl_Position|project_vertex/);
    }
    const { box, stars, unmount } = await sky();
    for (const m of [...box.material, stars.material]) {
      expect(m).toMatchObject({ depthWrite: false, depthTest: true, fog: false, toneMapped: false });
      const shader = { ...THREE.ShaderLib.basic, uniforms: {} };
      m.onBeforeCompile(shader as never, null as never);
      expect(shader.vertexShader).toContain('gl_Position.z = gl_Position.w;');
    }
    // once all that is solid is there; and the stars before whatever else is see-through
    expect([box.renderOrder > 0, stars.renderOrder < 0]).toEqual([true, true]);
    await unmount();
  });

  it('loses the hills painted on its four sides in rain and in mist, up to their peaks, and shows them on a clear day', async () => {
    for (const variant of ['grass', 'mountains'] as const) {
      const { box, frames, unmount } = await sky(variant);
      expect(box.material.map((m) => m.onBeforeCompile === veiled)).toEqual([true, true, false, false, true, true]);
      const shader = { ...THREE.ShaderLib.basic, uniforms: {} as Record<string, THREE.IUniform> };
      veiled(shader);
      // after the picture's colour is known, in the light that is on the sky, by how high on the picture one looks
      expect(shader.fragmentShader).toMatch(/#include <map_fragment>\s+diffuseColor\.rgb = mix\(diffuseColor\.rgb, diffuse \* veilHorizon, veil \* \(1\.0 - smoothstep\(veilPeaks, .* vMapUv\.y\)\)\);/);
      const { veil, veilPeaks, veilHorizon } = shader.uniforms;
      const hidden = async (rain: number, mist: number) => { Object.assign(worldEnv, { rain, mist }); await frames(1); return veil.value; };
      expect([await hidden(0, 0), await hidden(1, 0), await hidden(0, 1), await hidden(0.5, 0), await hidden(0.5, 0.5)]).toEqual([0, 1, 1, 0.5, 0.75]);
      expect([veilPeaks.value, veilHorizon.value]).toEqual([SKIES[variant].peaksV, HORIZON[variant]]);
      await unmount();
    }
  });

  it('has no star before the hills painted on it', async () => {
    for (const variant of ['grass', 'mountains'] as const) {
      const { stars, unmount } = await sky(variant);
      const { horizonV, peaksV } = SKIES[variant];
      const at = stars.geometry.getAttribute('position');
      let lowest = 1;
      for (let i = 0; i < at.count; i++) {
        // where on a side's picture it is seen, from the middle of a box one wide (over its rim: on the top)
        const v = horizonV + (at.getY(i) / Math.max(Math.abs(at.getX(i)), Math.abs(at.getZ(i)))) * 0.5;
        lowest = Math.min(lowest, v);
      }
      expect(lowest).toBeGreaterThanOrEqual(peaksV - 1e-6);
      expect(lowest).toBeLessThan(peaksV + 0.1); // (down to them, though)
      expect(at.count).toBeGreaterThan(200);
      await unmount();
    }
  });

  it('is round the player wherever they are, its painted hills at the height of their eye', async () => {
    const { box, stars, frames, unmount } = await sky();
    for (const at of [[0, 1.6, 26], [2444, 17, 1072]]) {
      camera.position.set(at[0], at[1], at[2]);
      await frames(1);
      expect(stars.position.toArray()).toEqual(at);
      expect([box.position.x, box.position.z]).toEqual([at[0], at[2]]);
      const { max, min } = new THREE.Box3().setFromObject(box);
      expect((at[1] - min.y) / (max.y - min.y)).toBeCloseTo(0.235, 6);
    }
    await unmount();
  });
});
