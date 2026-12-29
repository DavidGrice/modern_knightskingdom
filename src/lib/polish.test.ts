import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GOLD, PolishedMaterial } from './polish';

/** what is left of three's own shader for this kind of material, once it is polished metal's */
function compiled(material: PolishedMaterial) {
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, fragmentShader: THREE.ShaderLib.phong.fragmentShader };
  material.onBeforeCompile(shader);
  return shader;
}

describe('PolishedMaterial', () => {
  it("mirrors the picture in its own colour, whatever light three's shader finds to fall on it", () => {
    const { fragmentShader, uniforms } = compiled(new PolishedMaterial());
    const order = [
      'uniform sampler2D surroundings;', '#include <normal_fragment_maps>', 'streak = texture2D( surroundings', 'vec3 shows = diffuseColor.rgb * 0.7 * pow( streak',
      '#include <lights_phong_fragment>', '#include <lights_fragment_end>', 'reflectedLight.indirectDiffuse = shows * luminance( reflectedLight.indirectDiffuse )', 'vec3 outgoingLight =',
    ].map((line) => fragmentShader.indexOf(line));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(uniforms.surroundings.value).toBeInstanceOf(THREE.DataTexture);
  });

  it('is one program and one picture however many there are, and what is copied from one is polished too', () => {
    const gold = new PolishedMaterial(GOLD), copy = gold.clone();
    expect(copy).toBeInstanceOf(PolishedMaterial);
    expect(copy.color.getHexString()).toBe('dec288');
    expect(copy.customProgramCacheKey()).toBe(gold.customProgramCacheKey());
    expect(compiled(copy).uniforms.surroundings).toBe(compiled(gold).uniforms.surroundings);
  });

  it('mirrors a picture with the tones of the original\'s, that goes round without a seam', () => {
    const { data, width, height } = compiled(new PolishedMaterial()).uniforms.surroundings.value.image as { data: Uint8Array; width: number; height: number };
    const dots = [...data].sort((a, b) => a - b), share = (part: number) => dots[Math.floor(part * (dots.length - 1))];
    // (of the original's the darkest is 49, half are over 155, and the lightest is 235)
    expect([share(0), share(0.5), share(1)].map((dot) => Math.round(dot / 20) * 20)).toEqual([60, 160, 240]);
    /** the greatest step from a dot to the next, from column `x` to column `to`, or from row to row */
    const step = (x: number, to: number, across: boolean) => Math.max(...Array.from({ length: across ? height : width }, (_, i) => (
      Math.abs(across ? data[i * width + x] - data[i * width + to] : data[x * width + i] - data[to * width + i])
    )));
    for (const across of [true, false]) {
      const inside = Math.max(...Array.from({ length: width - 1 }, (_, i) => step(i, i + 1, across)));
      expect(step(width - 1, 0, across)).toBeLessThanOrEqual(inside);
    }
  });
});
