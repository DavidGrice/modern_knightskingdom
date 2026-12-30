// The picture that every surface looks its lamps up in, and that three's shaders do so.
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { lampsAt, layLamps, LIT_TO, LOOKS, MOST_IN_A_SQUARE, MOST_LAMPS, putOutLamps, SHADOW_MARGIN, type Lamp } from './lamps';
import { Row } from './lampShadows';

const lamp = (x: number, z: number, reach = 10): Lamp => ({ x, y: 2, z, reach, light: new THREE.Color(1, 1, 1), dark: 0, row: 0, shade: 0, steady: { x, z, bright: 1 } });
const EYE = { x: 0, y: 2, z: 0 };
afterEach(putOutLamps);

describe('the lamps that a spot looks up', () => {
  it('are those whose light comes there, wherever the camera is', () => {
    for (const x of [0, 1003.7, -512.2]) {
      layLamps([lamp(x, 0), lamp(x + 30, 0), lamp(x + 16, 0)], { ...EYE, x });
      expect([lampsAt(x, 0), lampsAt(x + 7.5, 1).sort(), lampsAt(x + 21, 0).sort(), lampsAt(x + 100, 0)]).toEqual([[0], [0, 2], [1, 2], []]);
    }
  });

  it('are all there within their reach, and none is asked in vain from much farther off', () => {
    const lamps = Array.from({ length: MOST_LAMPS }, (_, i) => lamp(((i * 37) % 200) - 100, ((i * 91) % 220) - 110, 3 + (i % 5) * 4));
    layLamps(lamps, EYE);
    for (let i = 0; i < 4000; i++) {
      const x = ((i * 53.7) % 260) - 130, z = ((i * 17.3) % 260) - 130, here = lampsAt(x, z);
      const far = lamps.map((one) => Math.hypot(one.x - x, one.z - z) - one.reach);
      if (here.length < MOST_IN_A_SQUARE) for (const [k, off] of far.entries()) if (off < 0) expect(here, `${x} ${z}`).toContain(k);
      for (const k of here) expect(far[k]).toBeLessThan(5 * Math.SQRT2);
    }
  });

  it('are those that do the most for it where there are too many, as many as it is said', () => {
    const row = Array.from({ length: 40 }, (_, i) => lamp(2.5 + i * 0.2, 2.5));
    layLamps(row, EYE);
    expect(lampsAt(1, 1)).toEqual(Array.from({ length: MOST_IN_A_SQUARE }, (_, i) => i));
    layLamps(row, EYE, 5);
    expect(lampsAt(1, 1)).toEqual([0, 1, 2, 3, 4]);
    layLamps([...row.slice(0, 5), { ...lamp(9, 2.5), dark: 0.8 }, { ...lamp(4, 2.5), steady: { x: 4, z: 2.5, bright: 9 } }], EYE, 5);
    expect(lampsAt(1, 1)).toEqual([5, 6, 0, 1, 2]); // (a darkness always tells)
  });

  it('are the same from wherever one looks, in whatever order they come', () => {
    const lamps = Array.from({ length: 50 }, (_, i) => lamp(((i * 7.3) % 30) - 15, ((i * 11.9) % 30) - 15, 12)), told = (those: readonly Lamp[], eye: typeof EYE) => {
      layLamps(those, eye, 5);
      return [-12, -4, 3, 11].flatMap((x) => [-9, 1, 14].map((z) => lampsAt(x, z).map((k) => lamps.indexOf(those[k]))));
    };
    expect(told([...lamps].reverse(), { x: 23, y: 9, z: -31 })).toEqual(told(lamps, EYE));
  });

  it('are none once they are put out, or where nothing is lit any more', () => {
    layLamps([lamp(LIT_TO - 1, 0), lamp(400, 0)], EYE);
    expect([lampsAt(LIT_TO - 1, 0), lampsAt(400, 0)]).toEqual([[0], []]);
    putOutLamps();
    expect(lampsAt(LIT_TO - 1, 0)).toEqual([]);
  });
});

it('a spot looks itself up in the shadow map where the lamp has drawn it', () => {
  const row = new Row(null!, 0), light = new THREE.Object3D(), at = new THREE.Vector3(3, 2, -5);
  light.matrixWorld.makeTranslation(at);
  row.camera.far = 12;
  row.camera.updateProjectionMatrix();
  for (let i = 0; i < 300; i++) {
    const far = new THREE.Vector3(Math.sin(i * 1.7), Math.sin(i * 2.9 + 1), Math.cos(i * 4.1)).multiplyScalar(5), [x, y, z] = far.toArray(), ahead = Math.max(...far.toArray().map(Math.abs));
    // (the shader's own reckoning, in lib/lamps.ts)
    const way = ahead === Math.abs(x) ? (x > 0 ? 0 : 1) : ahead === Math.abs(y) ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5, [, right, up] = LOOKS[way];
    const looked = [far.dot(right) / ahead / SHADOW_MARGIN, far.dot(up) / ahead / SHADOW_MARGIN, 2 * (12 - 12 * 0.12 / ahead) / (12 - 0.12) - 1];
    row.updateMatrices(light, way);
    const drawn = far.add(at).applyMatrix4(row.camera.matrixWorldInverse).applyMatrix4(row.camera.projectionMatrix);
    expect(drawn.toArray()).toEqual(looked.map((v) => expect.closeTo(v, 5)));
    expect(Math.max(Math.abs(drawn.x), Math.abs(drawn.y))).toBeLessThan(1);
  }
});

it('asks for shadows in the one way that does not have Windows write out its loops, ten seconds to a material', () => {
  const { lights_pars_begin: chunk } = THREE.ShaderChunk;
  expect(chunk).toContain('texture( lampShadows');
  expect(chunk).not.toMatch(/texture\w+\( lampShadows/);
});

it("every material of three's that light falls on looks them up, and in one and the same picture", () => {
  const { lights_pars_begin: first, lights_fragment_begin: then, lights_fragment_end: last } = THREE.ShaderChunk;
  for (const [chunk, has] of [[first, 'uniform vec4 lampGround;'], [then, 'texelFetch( lampPicture'], [last, 'irradiance *= lampDark;']]) expect(chunk).toContain(has);
  for (const { uniforms, fragmentShader } of [THREE.ShaderLib.lambert, THREE.ShaderLib.phong, THREE.ShaderLib.physical]) {
    for (const chunk of ['lights_pars_begin', 'lights_fragment_begin', 'lights_fragment_end']) expect(fragmentShader).toContain(`#include <${chunk}>`);
    const own = THREE.UniformsUtils.clone(uniforms) as Record<string, THREE.IUniform>;
    for (const name of ['lampPicture', 'lampShadows'] as const) expect(own[name].value).toBe((uniforms as Record<string, THREE.IUniform>)[name].value);
  }
});
