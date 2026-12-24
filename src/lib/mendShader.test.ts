import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { mendShader } from './mendShader';

const { common } = THREE.ShaderChunk;
afterEach(() => { THREE.ShaderChunk.common = common; });

describe('mendShader', () => {
  it('has the one thing stand where the other did, once, and nothing else changed', () => {
    THREE.ShaderChunk.common = 'a = 1; b = 1; a = 1;';
    mendShader('common', 'a = 1;', 'a = $&;');
    expect(THREE.ShaderChunk.common).toBe('a = $&; b = 1; a = 1;');
  });
  it('is done once, however often it is asked for', () => {
    THREE.ShaderChunk.common = 'a = 1;';
    for (let i = 0; i < 2; i++) mendShader('common', 'a', 'a + a');
    expect(THREE.ShaderChunk.common).toBe('a + a = 1;');
  });
  it('says so when there is nothing to mend: three has become another', () => {
    expect(() => mendShader('common', 'no such thing', 'some other')).toThrow(/"common"/);
  });
});

describe("what the game mends of three's own", () => {
  it('is still there to be mended, and stands in the shaders the game draws with', async () => {
    const { lights_fragment_begin: lights, shadowmap_vertex: spots, shadowmap_pars_fragment: shadows } = THREE.ShaderChunk;
    await import('./plastic');
    await import('./shadows');
    const { ShaderChunk } = THREE;
    expect(ShaderChunk.lights_fragment_begin).not.toBe(lights);
    expect(ShaderChunk.shadowmap_vertex).not.toBe(spots);
    expect(ShaderChunk.shadowmap_pars_fragment).not.toBe(shadows);
    // (what is mirrored is worked out where the light that falls on a surface from all round is, and only for what shines)
    expect(ShaderChunk.lights_fragment_begin.indexOf('mirroredFrom')).toBeGreaterThan(ShaderChunk.lights_fragment_begin.indexOf('#if defined( RE_IndirectSpecular )'));
    for (const name of ['lambert', 'standard'] as const) {
      expect(THREE.ShaderLib[name].fragmentShader).toContain('#include <lights_fragment_begin>');
      expect(THREE.ShaderLib[name].fragmentShader).toContain('#include <shadowmap_pars_fragment>');
      expect(THREE.ShaderLib[name].vertexShader).toContain('#include <shadowmap_vertex>');
    }
  });
});
