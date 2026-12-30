import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlameMaterial, flamesOf, isFlame, lightFlames } from './flames';
import { pictureName } from './modelPictures';

const picture = (number: number) => new THREE.MeshStandardMaterial({ name: pictureName(number), map: new THREE.Texture(), opacity: 0.8, transparent: true });

/** flames as the original's torches have them, a flat piece each: 8 wide along x and 25 tall, its foot at height 0 (heights
 *  grow downwards), `at` that far along x, showing the first of the strip's drawings */
function flames(material: THREE.Material | THREE.Material[], ...at: number[]): THREE.Mesh {
  const quad = (x: number) => [[x, 0, 0], [x + 8, 0, 0], [x + 8, -25, 0], [x, 0, 0], [x + 8, -25, 0], [x, -25, 0]].flat();
  const drawing = [[0, 1], [0.03, 1], [0.03, 0.25], [0, 1], [0.03, 0.25], [0, 0.25]].flat();
  const geometry = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap(quad), 3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(at.flatMap(() => drawing), 2));
  return new THREE.Mesh(geometry, material);
}
const cornersOf = (mesh: THREE.Mesh): number[][] => {
  const { array, itemSize } = mesh.geometry.getAttribute('flame');
  return Array.from({ length: array.length / itemSize }, (_, i) => [...array.slice(i * itemSize, (i + 1) * itemSize)].map((n) => n + 0));
};

afterEach(() => { vi.restoreAllMocks(); });

describe('lightFlames', () => {
  it('has the pieces that wear the strip burn, in the strip as they had it', () => {
    const strip = picture(10), mesh = flames(strip, 0, 40);
    lightFlames([mesh]);
    expect(isFlame(mesh.material)).toBe(true);
    expect(mesh.material).toMatchObject({ map: strip.map, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  });

  it('tells each corner how far it is from the middle of its flame, and which of the flames it is of', () => {
    const mesh = flames(picture(10), 0, 40);
    lightFlames([mesh]);
    const [left, right] = [-4, 4], flame = (nth: number) => [left, right, right, left, right, left].map((x) => [x, 0, 0, nth]);
    expect(cornersOf(mesh)).toEqual([...flame(0), ...flame(1)]);
    // whether they are all in one part of the model or in two
    const [one, another] = [flames(picture(10), 0), flames(picture(10), 40)];
    lightFlames([one, another]);
    expect([cornersOf(one), cornersOf(another)]).toEqual([flame(0), flame(1)]);
  });

  it('knows them in a part whose materials are a list, and leaves everything else as it is', () => {
    const pole = new THREE.MeshStandardMaterial({ color: 0x5c3b1b }), torch = flames([pole, picture(10)], 0, 40);
    torch.geometry.addGroup(0, 6, 0);
    torch.geometry.addGroup(6, 6, 1);
    const banner = picture(80), flag = flames(banner, 0);
    lightFlames([torch, flag]);
    expect((torch.material as THREE.Material[]).map((m) => (m === pole ? 'the pole' : isFlame(m)))).toEqual(['the pole', true]);
    expect(cornersOf(torch).map(([x, , , nth]) => [x, nth])).toEqual([...Array(6).fill([0, 0]), [-4, 0], [4, 0], [4, 0], [-4, 0], [4, 0], [-4, 0]]);
    expect(flag.material).toBe(banner);
    expect(flag.geometry.getAttribute('flame')).toBeUndefined();
  });
});

it('says where the flames of a shape are and how tall, two crossed cards being one of them, and none where nothing burns', () => {
  const pole = new THREE.MeshStandardMaterial(), torch = flames([pole, picture(10)], 0, 40, 41);
  torch.geometry.addGroup(0, 6, 0);
  torch.geometry.addGroup(6, 12, 1);
  lightFlames([torch]);
  expect(flamesOf(torch.geometry)).toEqual([{ at: new THREE.Vector3(44, -12.5, 0), tall: 25 }]);
  expect(flamesOf(new THREE.BoxGeometry())).toEqual([]);
});

describe('FlameMaterial', () => {
  /** what is left of three's own shader for this kind of material, once it is a flame's */
  const compiled = (material: FlameMaterial) => {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.basic;
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader, fragmentShader };
    material.onBeforeCompile(shader);
    return shader;
  };

  it('finds each place in three\'s shader that it changes', () => {
    const { vertexShader, fragmentShader, uniforms } = compiled(new FlameMaterial());
    expect(uniforms).toHaveProperty('flameNow');
    for (const line of ['attribute vec4 flame;', 'uniform float flameNow;', '#include <uv_vertex>', 'vMapUv.x +=', 'gl_Position = projectionMatrix * mvPosition;']) expect(vertexShader).toContain(line);
    expect(vertexShader).not.toContain('#include <project_vertex>');
    expect(fragmentShader).not.toContain('#include <fog_fragment>');
    expect(fragmentShader).toContain('mix( gl_FragColor.rgb, vec3( 0.0 ), fogFactor )');
  });

  it('is one program however many there are, and what is copied from one burns too', () => {
    const one = new FlameMaterial(new THREE.Texture(), 0.8), copy = one.clone();
    expect(isFlame(copy)).toBe(true);
    expect(copy).toMatchObject({ map: one.map, opacity: 0.8 });
    expect(copy.customProgramCacheKey()).toBe(one.customProgramCacheKey());
  });

  it('shows the 32 drawings one after the other, 15 a second, and then starts again', () => {
    const material = new FlameMaterial(), { flameNow } = compiled(material).uniforms;
    const at = (seconds: number): number => {
      vi.spyOn(performance, 'now').mockReturnValue(1000 * seconds);
      material.onBeforeRender();
      return Math.floor(flameNow.value + 1e-6);
    };
    expect([0, 1 / 15, 1, 31 / 15, 32 / 15, 600].map(at)).toEqual([0, 1, 15, 31, 0, 8]);
  });
});
