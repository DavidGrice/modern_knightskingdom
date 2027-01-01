import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { worldEnv } from '@/game/env';
import { MAX_WATERWORKS } from '@/game/waterworks';
import { meshesOf } from '@/lib/meshesOf';
import { mountScene } from '@/testing/scene';
import { COUNTRY, digGrass, GRASS, growGrass, paintGrass } from './grass';
import { TerrainRegions } from './TerrainRegions';

const { dayCount } = worldEnv;
afterEach(() => {
  worldEnv.dayCount = dayCount;
  growGrass(Infinity);
  digGrass([]);
});

type Uniforms = Record<string, { value: never }>;
/** `material`'s shader as it is drawn: of three's own, what it makes */
function shaderOf(material: THREE.Material, name: 'lambert' | 'depth') {
  const { vertexShader, fragmentShader } = THREE.ShaderLib[name];
  const shader = { uniforms: {} as Uniforms, vertexShader, fragmentShader };
  material.onBeforeCompile(shader as never, null as never);
  return shader;
}

describe('the grass', () => {
  it('is one and the same on the field and on the hills in it', async () => {
    const { scene, unmount } = await mountScene(createElement(TerrainRegions));
    const hills = meshesOf(scene).filter((mesh) => mesh.geometry instanceof THREE.PlaneGeometry);
    expect(hills.length).toBeGreaterThan(1);
    for (const hill of hills) expect(hill.material).toBe(GRASS);
    await unmount();
  });

  it('is as it was painted in spring, and goes over to the colour of each other season and back, as that comes', () => {
    const season = () => (shaderOf(GRASS, 'lambert').uniforms.season.value as THREE.Vector4).toArray();
    const seen: number[][] = [];
    for (const day of [0, 3, 6, 9]) {
      worldEnv.dayCount = day;
      growGrass(Infinity);
      seen.push(season());
    }
    const [spring, ...others] = seen;
    expect(spring[3]).toBe(0);
    for (const [, , , share] of others) expect(share).toBeGreaterThan(0.3);
    expect(new Set(seen.map(String)).size).toBe(4);
    const [, , autumn, winter] = seen;
    expect(autumn[0]).toBeGreaterThan(autumn[1]); // brown
    expect(Math.min(...winter.slice(0, 3))).toBeGreaterThan(0.5); // pale
    worldEnv.dayCount = 12;
    growGrass(1);
    expect(season()[3]).toBeGreaterThan(0.3); // not at once
    for (let s = 0; s < 40; s++) growGrass(1);
    season().forEach((v, i) => expect(v).toBeCloseTo(spring[i], 2));
  });

  it('leaves whatever else lies on the ground its own colour but in winter, when there is snow on that too', () => {
    const { uniforms, fragmentShader } = shaderOf(COUNTRY, 'lambert'), snow: unknown[] = [];
    for (const day of [0, 3, 6, 9, 12]) {
      worldEnv.dayCount = day;
      growGrass(Infinity);
      snow.push(uniforms.snow.value);
    }
    expect(snow).toEqual([0, 0, 0, 1, 0]);
    expect(fragmentShader).toContain('vSoil.a * ( 1.0 - 0.3 * snow )');
    expect(fragmentShader).toContain('uniform float snow;');
  });

  it('is left out wherever a waterway is dug, on the hills and in the field', () => {
    digGrass([{ x: 10, z: -20, halfX: 3, halfZ: 6 }, { x: -4, z: 0, halfX: 4, halfZ: 4 }]);
    for (const shader of [shaderOf(GRASS, 'lambert'), shaderOf(COUNTRY, 'lambert')]) {
      const { dug, dugCount } = shader.uniforms;
      expect(dugCount.value).toBe(2);
      expect((dug.value as THREE.Vector4[]).slice(0, 2).map((v) => v.toArray())).toEqual([[7, 13, -26, -14], [-8, 0, -4, 4]]);
      expect(shader.fragmentShader).toContain('discard;');
      expect(shader.fragmentShader).toContain('varying vec2 vAcross;');
      expect(shader.vertexShader).toContain('varying vec2 vAcross;');
      expect(shader.vertexShader).toContain('vAcross = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    }
  });

  it('can have as many holes as there may be waterways, and more do not trouble it', () => {
    const { dug, dugCount } = shaderOf(GRASS, 'lambert').uniforms;
    digGrass(Array.from({ length: MAX_WATERWORKS + 3 }, () => ({ x: 0, z: 0, halfX: 3, halfZ: 3 })));
    expect([dugCount.value, (dug.value as unknown[]).length]).toEqual([MAX_WATERWORKS, MAX_WATERWORKS]);
  });

  it('is plain green until its picture is there, and then as that has it', () => {
    expect([GRASS.map, GRASS.color.getHexString()]).toEqual([null, '36992d']);
    const picture = new THREE.Texture(), { version } = GRASS;
    paintGrass(null);
    expect(GRASS.map).toBeNull();
    paintGrass(picture);
    expect([GRASS.map, GRASS.color.getHexString()]).toEqual([picture, 'ffffff']);
    expect(GRASS.version).toBeGreaterThan(version); // (its shader is another with a picture)
  });
});
