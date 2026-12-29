import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PolishedMaterial } from '../polish';
import { GRIPS, gripOn, METALS, metalOn, StarIronMaterial } from './finishes';

const gray = new THREE.MeshStandardMaterial({ color: '#474134' }), silver = new PolishedMaterial();

describe('what a weapon is made of', () => {
  it('is one material of each metal and of each grip, for everybody', () => {
    const metals = METALS.map((metal) => metalOn(gray, metal, 'oak')), grips = GRIPS.map((grip) => gripOn(gray, 'steel', grip));
    expect(new Set([...metals, ...grips]).size).toBe(METALS.length + GRIPS.length);
    expect(METALS.map((metal) => metalOn(silver, metal, 'ash'))).toEqual(metals);
    // (the props' triangles are wound the other way round)
    for (const material of [...metals, ...grips.slice(1)]) expect(material.side).toBe(THREE.DoubleSide);
  });

  it('is what the original has, where it is iron with a plain grip', () => {
    expect(metalOn(gray, 'iron', 'plain')).toBe(gray);
    expect(gripOn(gray, 'gold', 'plain')).toBe(gray);
    // but the King's sword is polished from end to end: of iron it is gray, and its grip is of the metal it has
    expect((metalOn(silver, 'iron', 'plain') as THREE.MeshStandardMaterial).color.getHexString()).toBe('474134');
    expect(gripOn(silver, 'gold', 'plain')).toBe(metalOn(silver, 'gold', 'plain'));
  });

  it('star iron is polished metal whose crystals have been etched out, before it mirrors anything', () => {
    const star = metalOn(gray, 'star', 'plain') as StarIronMaterial;
    const { vertexShader, fragmentShader } = THREE.ShaderLib.phong;
    const shader = { uniforms: {}, vertexShader, fragmentShader } as THREE.WebGLProgramParametersWithUniforms;
    star.onBeforeCompile(shader);
    const order = ['uniform sampler2D surroundings;', 'varying vec3 onIt;', 'vec3 etched( vec3 at )', 'void main() {', 'diffuseColor.rgb *= etched( onIt );', '#include <normal_fragment_maps>', 'vec3 shows = diffuseColor.rgb', 'reflectedLight.directDiffuse = shows']
      .map((line) => shader.fragmentShader.indexOf(line));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(shader.vertexShader).toContain('onIt = position * 22.8571;');
    // a program of its own, not the one that plain polished metal has
    expect(star.customProgramCacheKey()).not.toBe(silver.customProgramCacheKey());
    expect(star.clone()).toBeInstanceOf(StarIronMaterial);
  });
});
