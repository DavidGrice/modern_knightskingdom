// How a blade is drawn that has an element in it. (That it looks like fire, or ice, is for the eye: /bench has every one of them.)
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LEAPING, SICKENING, surgeAt, temperNow, temperOf } from './quenched';
import { ELEMENT_COLOURS, ELEMENTS } from './tempers';

afterEach(() => { vi.unstubAllGlobals(); });
const ALL = [...ELEMENTS.flatMap((element) => Object.values(temperOf(element))), LEAPING, SICKENING.air, SICKENING.motes];

describe('what an element is drawn with', () => {
  it('lies over whatever metal there is, by as much as it hides of it, and hides nothing that is behind it from others', () => {
    for (const { transparent, premultipliedAlpha, depthWrite, blending, side } of ALL) {
      expect({ transparent, premultipliedAlpha, depthWrite, blending, side }).toEqual({ transparent: true, premultipliedAlpha: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide });
    }
    for (const element of ELEMENTS) expect([temperOf(element).face.polygonOffset, temperOf(element).face.polygonOffsetFactor]).toEqual([true, -1]);
  });

  it('is one of each for all the blades there are, and of no two elements the same', () => {
    expect(temperOf('flame')).toBe(temperOf('flame'));
    for (const part of ['face', 'air', 'motes'] as const) expect(new Set(ELEMENTS.map((element) => temperOf(element)[part].fragmentShader)).size).toBe(ELEMENTS.length);
    expect(new Set(Object.values(ELEMENT_COLOURS)).size).toBe(ELEMENTS.length);
  });

  it('is written out whole: with nothing left open in it, each bracket closed, no whole number to reckon with, and haze over it by as much as it hides', () => {
    for (const { vertexShader, fragmentShader } of ALL) for (const text of [vertexShader, fragmentShader]) {
      expect(text).not.toMatch(/undefined|NaN|Infinity|\$\{|\[object/);
      for (const [open, close] of ['()', '{}', '[]']) expect(text.split(open).length).toBe(text.split(close).length);
      expect(text.match(/void main\(\)/g)).toHaveLength(1);
      expect(text).not.toMatch(/[*+\/-] *\d+(?![\d.])/);
    }
    // (three's own way with haze would show the whole piece, also where there is nothing on it)
    for (const { fragmentShader } of ALL) expect(fragmentShader).toContain('mix( gl_FragColor.rgb, fogColor * gl_FragColor.a, fogFactor )');
  });

  it('goes by one clock, which is set as it is drawn, but for the lightning that leaps, which is always at its strongest', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    vi.spyOn(performance, 'now').mockReturnValue(12_500);
    temperOf('venom').air.onBeforeRender();
    for (const { uniforms } of ALL) expect(uniforms.now.value).toBe(12.5);
    expect([temperOf('lightning').air.uniforms.surge.value, LEAPING.uniforms.surge.value]).toEqual([surgeAt(12.5), 1]);
    vi.restoreAllMocks();
  });

  it('stands still for whoever wants little movement', () => {
    let calm = false;
    vi.stubGlobal('window', { matchMedia: () => ({ matches: calm }) });
    const at = (now: number) => { vi.spyOn(performance, 'now').mockReturnValue(now); return temperNow(); };
    expect([at(1000), at(9000)]).toEqual([1, 9]);
    calm = true;
    expect(at(1000)).toBe(at(9000));
    vi.restoreAllMocks();
  });
});

it('lightning hums, and leaps up every now and then, but is never out nor more than all there is', () => {
  const all = Array.from({ length: 6000 }, (_, i) => surgeAt(i / 100));
  expect([Math.min(...all) > 0.4, Math.max(...all) <= 1, Math.max(...all) > 0.85]).toEqual([true, true, true]);
  // (most of the time it only hums)
  expect(all.filter((much) => much < 0.6).length / all.length).toBeGreaterThan(0.5);
});
