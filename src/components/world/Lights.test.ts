// What shines in a scene lights what is drawn of that scene, and nothing else; and there is one way to shine.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h, Fragment, type ReactNode } from 'react';
import { createPortal } from '@react-three/fiber';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { LIGHTS, ofFlame } from '@/game/data/lights';
import { worldEnv } from '@/game/env';
import { lampsFor, type Firelight } from '@/game/firelight';
import { GRAPHICS_QUALITY_LIST } from '@/game/graphicsProfiles';
import { useAppStore } from '@/game/store/appStore';
import { lampsAt, MOST_IN_A_SQUARE, SHADOW_ROWS } from '@/lib/lamps';
import { mountScene, type Mounted } from '@/testing/scene';
import Lights from './Lights';
import Shine from './Shine';

let world: Mounted;
/** draws the scene as three does, and says how many lamps are there for it, and how many after it */
async function drawn(frames = 20): Promise<[during: number, after: number]> {
  const { scene, camera, gl } = world;
  let during = 0;
  for (let i = 0; i < frames; i++) {
    await world.frames(1);
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    scene.onBeforeRender(gl, scene, camera, null!, null!, null!);
    during = lampsAt(0, 0).length;
    scene.onAfterRender(gl, scene, camera, null!, null!, null!);
  }
  return [during, lampsAt(0, 0).length];
}
const halos = () => { const { geometry, visible } = world.scene.getObjectByName('halos') as THREE.Mesh<THREE.InstancedBufferGeometry>; return visible ? geometry.instanceCount : 0; };
const mount = async (...children: ReactNode[]) => { world = await mountScene(h(Fragment, null, h(Lights), ...children)); };
afterEach(async () => {
  await world?.unmount();
  worldEnv.night = 0;
});

describe('the lights of a scene', () => {
  it('light what is drawn of it, and no portrait that is drawn after', async () => {
    await mount(h(Shine, { key: 1, light: LIGHTS.torch, position: [1, 2, 0] }));
    expect(await drawn()).toEqual([1, 0]);
    await world.unmount();
    expect(lampsAt(0, 0)).toEqual([]);
  });

  it('are those of the world, whatever is held in a hand that has a frame of its own', async () => {
    const hand = new THREE.Group();
    await mount(h('primitive', { key: 1, object: hand }), h(Fragment, { key: 2 }, createPortal(createPortal(h(Shine, { light: LIGHTS.spellInHand }), new THREE.Group()), hand)));
    expect(await drawn()).toEqual([0, 0]); // (that hand is nowhere yet)
    await world.unmount();
    await mount(h('primitive', { key: 1, object: hand }), h(Fragment, { key: 2 }, createPortal(h(Shine, { light: LIGHTS.spellInHand }), hand)));
    expect(await drawn()).toEqual([1, 0]);
  });

  it('reach less far, or throw no shadows, for a player who has turned them down', async () => {
    const { settings } = useAppStore.getState(), lit = async (patch: Partial<typeof settings>) => {
      useAppStore.setState({ settings: { ...settings, ...patch } });
      return (await drawn())[0];
    };
    await mount(...[1, 13].map((x) => h(Shine, { key: x, light: LIGHTS.torch, position: [x, 2, 0] })));
    expect([await lit({}), await lit({ firelight: 'plain' }), await lit({ firelight: 'low' })]).toEqual([2, 2, 1]);
    useAppStore.setState({ settings });
    for (const { id, lamps } of GRAPHICS_QUALITY_LIST) {
      const shadows = (patch: { shadows?: boolean; firelight?: Firelight }) => lampsFor({ graphicsQuality: id, shadows: true, firelight: 'full', ...patch }).shadows;
      expect([shadows({}), shadows({ shadows: false }), shadows({ firelight: 'plain' }), shadows({ firelight: 'low' })]).toEqual([lamps.shadows, 0, 0, 0]);
    }
  });

  it('have the air glow round them in the dark', async () => {
    await mount(h(Shine, { key: 1, light: LIGHTS.campfire }), h(Shine, { key: 2, light: LIGHTS.lava }));
    worldEnv.night = 1;
    await drawn();
    expect(halos()).toBe(1); // (a pool of lava has none)
  });
});

describe('what shines, and how much of it a machine is asked for', () => {
  it('is within what there is room for', () => {
    for (const { lamps } of GRAPHICS_QUALITY_LIST) {
      expect(lamps.mostAtOnce).toBeLessThanOrEqual(MOST_IN_A_SQUARE);
      expect(lamps.shadows).toBeLessThanOrEqual(SHADOW_ROWS);
    }
  });

  it("is a torch's light for a flame as tall as our torch's, and more the taller it is", () => {
    expect(ofFlame(0.42)).toEqual(LIGHTS.torch);
    const [small, castle, giant] = [0.1, 1.28, 8].map(ofFlame);
    expect([small.reach < 7, castle.reach > 16, giant.reach > 35, giant.halo! < 12]).toEqual([true, true, true, true]);
  });

  // Every lamp of three's costs something on all that is drawn, near and far, and has all materials made anew as it comes and
  // goes. Pictures of their own (a portrait, the front door, a bench) may have some, and so may the daylight down a shaft.
  it("is never one of three's own lamps", () => {
    const files = (readdirSync('src/components', { recursive: true }) as string[]).filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file));
    const has = (what: RegExp) => files.filter((file) => what.test(readFileSync(join('src/components', file), 'utf8'))).map((file) => file.replaceAll('\\', '/'));
    expect(files.length).toBeGreaterThan(200);
    expect(has(/<pointLight|new THREE\.PointLight/)).toEqual([]);
    expect(has(/<spotLight|new THREE\.SpotLight/)).toEqual(['places/JewelDeeps.tsx']);
  });
});
