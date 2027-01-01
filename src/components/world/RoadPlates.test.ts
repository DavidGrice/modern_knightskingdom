// The road's plates in the grass: nothing of their green is drawn, and what lies under them is level and never over them.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PLATE_TOP } from '@/game/challengeGrounds/plan';
import { ROAD_TILE, routeCells } from '@/game/data/road';
import { homeGroundY } from '@/game/ground';
import { ROAD_OVER, withoutGrass } from './RoadPlates';

/** as the shader asks it, of a colour as it is written in a picture */
const isLeftOut = (hex: string): boolean => {
  const { fragmentShader } = compiled(), times = Number(/\* ([\d.]+) \) discard/.exec(fragmentShader)![1]), { r, g, b } = new THREE.Color(hex);
  return g > Math.max(r, b, 0.003) * times;
};
function compiled(): { vertexShader: string; fragmentShader: string } {
  const material = new THREE.MeshStandardMaterial(), shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  withoutGrass(material);
  material.onBeforeCompile(shader as never, null as never);
  return shader;
}

describe("the road's plates", () => {
  it('are drawn without what is green on them, light or dark, and with all of the road', () => {
    for (const green of ['#237841', '#184632', '#2f7a35', '#4b9f4a', '#0f4a22', '#36992d']) expect(isLeftOut(green), green).toBe(true);
    for (const road of ['#d9bb7b', '#958a73', '#c9a35f', '#8a6b3f', '#6d6e5c', '#ffffff', '#05131d', '#9ba19d', '#1b2a34']) expect(isLeftOut(road), road).toBe(false);
  });

  it('thin out into the grass along the road, under whatever else one sees through and with nothing to be seen of their walls', () => {
    const material = new THREE.MeshStandardMaterial(), part: { renderOrder?: number } = {};
    withoutGrass(material, part);
    expect([material.transparent, material.depthWrite]).toEqual([true, false]);
    expect(part.renderOrder).toBeLessThan(0);
    const { vertexShader, fragmentShader } = compiled();
    expect(fragmentShader).toMatch(/diffuseColor\.a = smoothstep\( 0\.2, 0\.95, road \/ 17\.0 \)/);
    expect(vertexShader).toContain('vec3 transformed = vec3( position.x, 0.0700, position.z );');
  });

  it('lie on level ground at home, a little over it', () => {
    for (const [x, z] of routeCells()) for (const i of [-0.5, 0, 0.5]) for (const k of [-0.5, 0, 0.5]) expect(homeGroundY((x + i) * ROAD_TILE, (z + k) * ROAD_TILE)).toBe(0);
    expect(PLATE_TOP).toBe(ROAD_OVER);
  });
});
