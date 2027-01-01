import { createElement, Fragment } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FAIR } from '@/game/data/airs';
import { SKIES, type SkyId } from '@/game/data/skies';
import { airHere } from '@/game/air';
import { skyLight, worldEnv } from '@/game/env';
import { playerState } from '@/game/playerState';
import { LOTS, type RealmPlace } from '@/game/realm/plan';
import { useGameStore } from '@/game/store/gameStore';
import { mountGround, unmountGround } from '@/game/ground';
import { plate } from '@/testing/ground';
import { mountScene } from '@/testing/scene';
import { atTheBack, footOf, GameSky, hazeIn, HORIZON, overhead, veiled } from './Sky';

/** the player's camera, to be moved about */
let camera!: THREE.Camera;
function Eye() {
  camera = useThree((s) => s.camera);
  return null;
}

beforeEach(() => { vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => new THREE.Texture()); });
afterEach(() => { vi.restoreAllMocks(); unmountGround(); Object.assign(worldEnv, { rain: 0, mist: 0 }); useGameStore.setState({ destination: null }); Object.assign(playerState, { x: 0, z: 0 }); });

const middleOf = (place: RealmPlace) => ({ x: LOTS[place].x, z: LOTS[place].z });
/** the sky over home, or over the Frozen Pass */
async function sky(variant: SkyId = 'grass') {
  const place = variant === 'mountains' ? 'template-07' : null;
  useGameStore.setState({ destination: place });
  Object.assign(playerState, place ? middleOf(place) : { x: 0, z: 0 });
  const mounted = await mountScene(createElement(Fragment, {}, createElement(GameSky), createElement(Eye)));
  await mounted.frames(3);
  const boxes = mounted.scene.children.filter((o) => (o as THREE.Mesh).isMesh && o.visible), box = boxes[0] as THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>;
  expect(boxes).toHaveLength(1);
  const stars = mounted.scene.children.find((o) => (o as THREE.Points).isPoints) as THREE.Points<THREE.BufferGeometry, THREE.Material>;
  return { ...mounted, box, stars };
}

/** What the sky's sides have three's shader do once the picture's colour is known, worked out here line by line: how much of
 *  what is painted on them the haze hides at a spot of the picture. (Its few words mean the same in both languages.) */
function hiding(box: THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>) {
  const shader = { ...THREE.ShaderLib.basic, uniforms: {} as Record<string, THREE.IUniform> };
  box.material[0].onBeforeCompile(shader as never, null as never);
  const [, lines] = /#include <map_fragment>\n((?:\tfloat .*\n)+)\tdiffuseColor\.rgb = mix\(diffuseColor\.rgb, wash \* diffuse, washed\);\n\tdiffuseColor\.rgb = mix\(diffuseColor\.rgb, haze, hidden\);/.exec(shader.fragmentShader)!;
  const smoothstep = (from: number, to: number, x: number) => {
    const t = THREE.MathUtils.clamp((x - from) / (to - from), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const work = new Function('vMapUv', 'smoothstep', 'max', 'sqrt', ...Object.keys(shader.uniforms), `${lines.replaceAll('float ', 'const ')} return hidden;`);
  return {
    uniforms: shader.uniforms,
    /** at the spot of a side that one sees `aside` of its middle (-1 to 1, from edge to edge), going `up` for one ahead */
    hidden: (up: number, aside = 0): number => {
      const { horizon } = shader.uniforms, y = horizon.value + (up * Math.hypot(1, aside)) / 2;
      return work({ x: (aside + 1) / 2, y }, smoothstep, Math.max, Math.sqrt, ...Object.values(shader.uniforms).map(({ value }) => value));
    },
  };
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
      expect(box.material.map((m) => m.onBeforeCompile.name)).toEqual(['veil', 'veil', 'overhead', 'atTheBack', 'veil', 'veil']);
      const { hidden, uniforms } = hiding(box), { horizonV, peaksV } = SKIES[variant], peaks = (peaksV - horizonV) * 2;
      // (the lowest of them just over the haze that the homestead's own meadow is lost in)
      const inWeather = async (rain: number, mist: number) => { Object.assign(worldEnv, { rain, mist }); await frames(1); return [0.03, peaks / 2, peaks].map((up) => hidden(up)); };
      expect(await inWeather(0, 0)).toEqual([0, 0, 0]);
      expect(await inWeather(1, 0)).toEqual([1, 1, 1]);
      expect(await inWeather(0, 1)).toEqual([1, 1, 1]);
      expect(await inWeather(0.5, 0)).toEqual([0.5, 0.5, 0.5]);
      expect(await inWeather(0.5, 0.5)).toEqual([0.75, 0.75, 0.75]);
      // and thins out above them
      const above = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6].map((more) => hidden(peaks + more));
      expect(above).toEqual([...above].sort((a, b) => b - a));
      expect([above[0] < 0.75, above[2] > 0, above[5]]).toEqual([true, true, 0]);
      expect(uniforms.haze.value.toArray()).toEqual(hazeIn(airHere(variant === 'mountains' ? 'template-07' : null), skyLight(), new THREE.Color()).toArray());
      await unmount();
    }
  });

  it('has the painted hills come out of the haze that a plain is lost in, the higher over it one stands, and nothing of its own below the horizon', async () => {
    const { box, frames, scene, unmount } = await sky();
    scene.fog = new THREE.Fog('white', 150, 640);
    const { hidden } = hiding(box);
    const from = async (y: number) => { camera.position.set(1400, y, 1000); await frames(1); };
    // at home, on the ground: the land painted under the horizon is gone, and the hills over it come softly out of the haze,
    // three metres up for a hundred ahead. (With no such band the plain's last metres were a pale line under them.)
    const onTheGround = () => {
      expect([-0.4, -0.05, -0.001, 0].map((up) => hidden(up))).toEqual([1, 1, 1, 1]);
      expect([0.0075, 0.015, 0.0225].map((up) => hidden(up))).toEqual([expect.closeTo(0.84375, 6), expect.closeTo(0.5, 6), expect.closeTo(0.15625, 6)]);
      expect([0.03, 0.05, 0.2].map((up) => hidden(up))).toEqual([expect.closeTo(0, 6), 0, 0]);
    };
    await from(1.6);
    onTheGround();
    // from a hill 128 m over it the plain is lost in the haze where one looks down by one in five: up to as far over the
    // horizon the hills come out of it, on the corners of the box as in the middle of its sides
    await from(128);
    for (const aside of [0, 0.5, -1, 1]) {
      expect(hidden(-0.1, aside)).toBe(1);
      expect([0.05, 0.1, 0.15].map((up) => hidden(up, aside))).toEqual([expect.closeTo(0.84375, 6), expect.closeTo(0.5, 6), expect.closeTo(0.15625, 6)]);
      expect([hidden(0.2, aside), hidden(0.4, aside)]).toEqual([expect.closeTo(0, 6), 0]);
    }
    // as high over the plain from another land's mountains, and the farther one sees the less of it
    mountGround('template-03', plate(1400, 28, 1000, 400));
    await from(128);
    expect(hidden(0.1)).toBeCloseTo(0.5, 6);
    scene.fog = new THREE.Fog('white', 150, 1280);
    await from(128);
    expect([hidden(0.05), hidden(0.1)]).toEqual([expect.closeTo(0.5, 6), expect.closeTo(0, 6)]);
    // deep in a valley, lower than the meadow outside: as on the ground
    await from(3);
    onTheGround();
    // in the arena the land painted there is all there is past its edge
    mountGround('arena', plate(-4200, 0, 4200, 175));
    await from(128);
    expect([-0.4, -0.05, 0, 0.05].map((up) => hidden(up))).toEqual([0, 0, 0, 0]);
    // and in rain the more of the two hides them
    Object.assign(worldEnv, { rain: 0.6 });
    await from(128);
    expect(hidden(0.05)).toBeCloseTo(0.6, 6);
    unmountGround();
    await from(128);
    expect(hidden(-0.05)).toBe(1);
    await unmount();
  });

  it('has no star before the hills painted on it', async () => {
    for (const variant of ['grass', 'mountains'] as const) {
      const { stars, unmount } = await sky(variant);
      const { horizonV, peaksV } = SKIES[variant];
      const at = stars.geometry.getAttribute('position');
      let lowest = 1;
      const { start, count } = stars.geometry.drawRange;
      for (let i = start; i < start + count; i++) {
        // where on a side's picture it is seen, from the middle of a box one wide (over its rim: on the top)
        const v = horizonV + (at.getY(i) / Math.max(Math.abs(at.getX(i)), Math.abs(at.getZ(i)))) * 0.5;
        lowest = Math.min(lowest, v);
      }
      expect(lowest).toBeGreaterThanOrEqual(peaksV - 1e-6);
      expect(lowest).toBeLessThan(peaksV + 0.1); // (down to them, though)
      expect(count).toBeGreaterThan(150); // (they are strewn anew each time: of the grass sky some 190 to 240 are left)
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

  it('goes over from one painted sky into the other on the way to the Frozen Pass, and back, and fetches the second one only once', async () => {
    const load = vi.mocked(THREE.TextureLoader.prototype.load), { scene, frames, unmount } = await sky(), { x, z, halfZ } = LOTS['template-07'];
    load.mockClear();
    const looks = async (off: number) => {
      Object.assign(playerState, { x, z: z + halfZ + off });
      await frames(3);
      const seen = scene.children.filter((o) => (o as THREE.Mesh).isMesh && o.visible) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial[]>[];
      return seen.map(({ material }): [boolean, number] => [material[0].transparent, material[0].opacity]);
    };
    expect(await looks(900)).toEqual([[false, 1]]);
    expect(load).not.toHaveBeenCalled();
    expect(await looks(400)).toEqual([[false, 1]]);
    expect(load).toHaveBeenCalledTimes(5); // (long before one sees it)
    const [under, over] = await looks(90);
    expect([under, over[0], over[1] > 0.3 && over[1] < 0.7]).toEqual([[false, 1], true, true]);
    expect(await looks(-halfZ)).toEqual([[true, 1]]);
    expect(await looks(400)).toEqual([[false, 1]]);
    expect(load).toHaveBeenCalledTimes(5);
    await unmount();
  });

  it('is steeped in the color of the place on all sides and overhead', () => {
    const shaders = [veiled(footOf()), overhead].map((mend) => { const shader = { ...THREE.ShaderLib.basic, uniforms: {} as Record<string, THREE.IUniform> }; mend(shader); return shader; });
    for (const { fragmentShader, uniforms } of shaders) {
      expect(fragmentShader).toContain('diffuseColor.rgb = mix(diffuseColor.rgb, wash * diffuse, washed);');
      expect([Object.keys(uniforms).includes('wash'), Object.keys(uniforms).includes('washed')]).toEqual([true, true]);
      for (const name of Object.keys(uniforms)) expect(fragmentShader).toMatch(new RegExp(`uniform (float|vec3) [^;]*\\b${name}\\b`));
    }
    expect(shaders[0].uniforms.wash).toBe(shaders[1].uniforms.wash);
    expect(hazeIn(FAIR, [1, 1, 1], new THREE.Color()).toArray()).toEqual(HORIZON.grass.toArray());
  });
});
