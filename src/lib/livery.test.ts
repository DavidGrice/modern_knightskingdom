// Cedric's colors on what was King Leo's: which color becomes which, and what of a model stays as it is.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { unfurlObj, isCloth } from './cloth';
import { FlameMaterial } from './flames';
import { GlassMaterial, glassOf, isGlass } from './glass';
import { BULLS, bullOn, inLivery, inTheBulls } from './livery';
import { materialsOf, meshesOf } from './meshesOf';
import { PolishedMaterial, SILVER } from './polish';

const hex = (of: string, bright = false) => `#${inTheBulls(new THREE.Color(of), bright).getHexString()}`;
const light = (of: string) => new THREE.Color(of).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace).l;

describe("a color in Cedric's castle", () => {
  it('is black for blue, dark gray for sand, and red for what was red or gold', () => {
    expect(['#1e5aa8', '#4a7dd0', '#0b2a66'].map((of) => hex(of))).toEqual(Array(3).fill(BULLS.black));
    expect(['#d9bb7b', '#c8ac72'].map((of) => hex(of))).toEqual(Array(2).fill(BULLS.gray));
    expect(['#f7d117', '#b40000', '#d01012'].map((of) => hex(of))).toEqual(Array(3).fill(BULLS.red));
    expect(hex('#5c3a21')).toBe(BULLS.wood);
    expect(hex('#237841')).toBe(BULLS.grass);
  });

  it('is a darker gray for white and gray, the lighter one still the lighter, and black for black', () => {
    const grays = ['#ffffff', '#c0c0c0', '#8a8a8a', '#505050'].map((of) => light(hex(of)));
    for (let i = 1; i < grays.length; i++) expect(grays[i]).toBeLessThan(grays[i - 1]);
    expect(grays[0]).toBeLessThan(0.47);
    expect(light(hex('#0a0a0a'))).toBeCloseTo(light('#0a0a0a'), 2);
  });

  it('is red on a flag for blue, and black for gold', () => {
    expect([hex('#1e5aa8', true), hex('#f7d117', true)]).toEqual([BULLS.red, BULLS.black]);
  });

  it('leaves nothing blue, green or gold whatever it was', () => {
    const it = new THREE.Color(), told = { h: 0, s: 0, l: 0 };
    for (let h = 0; h < 360; h += 5) for (const s of [0.05, 0.3, 0.6, 1]) for (const l of [0.05, 0.3, 0.5, 0.8, 1]) {
      for (const bright of [false, true]) {
        const now = inTheBulls(new THREE.Color().setHSL(h / 360, s, l), bright, it).getHSL(told, THREE.SRGBColorSpace);
        expect(now.s < 0.25 || now.h * 360 < 30 || now.h * 360 > 330, `${h} ${s} ${l}`).toBe(true);
        expect(now.l).toBeLessThan(0.5);
      }
    }
  });
});

/** a square with a picture on it, or none, its corners of two colors if `own` */
function patch(material: THREE.Material, own?: readonly [string, string]): THREE.Mesh {
  const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  shape.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, 0, 1]).flat(), 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  if (own) shape.setAttribute('color', new THREE.Float32BufferAttribute(own.flatMap((of) => Array(3).fill(new THREE.Color(of).toArray()).flat()), 3));
  return new THREE.Mesh(shape, material);
}
const corner = (mesh: THREE.Mesh, i: number) => `#${new THREE.Color().fromBufferAttribute(mesh.geometry.getAttribute('color') as THREE.BufferAttribute, i).getHexString()}`;

describe('a model in his livery', () => {
  it('has the colors of its corners changed, and its studs with them, and no other copy of it has', () => {
    const plain = patch(new THREE.MeshStandardMaterial({ vertexColors: true }), ['#1e5aa8', '#d9bb7b']);
    const studs = patch(new THREE.MeshStandardMaterial({ name: 'tex001', vertexColors: true, map: new THREE.Texture() }), ['#1e5aa8', '#ffffff']);
    const model = new THREE.Group().add(plain, studs), his = meshesOf(inLivery(model.clone(true)));
    expect([corner(his[0], 0), corner(his[0], 5), corner(his[1], 0)]).toEqual([BULLS.black, BULLS.gray, BULLS.black]);
    expect((materialsOf(his[0])[0] as THREE.MeshStandardMaterial).color.getHexString()).toBe('ffffff');
    expect([corner(plain, 0), corner(plain, 5), corner(studs, 0)]).toEqual(['#1e5aa8', '#d9bb7b', '#1e5aa8']);
  });

  it('keeps its fire and its silver, and has red panes for blue ones', () => {
    const fire = new FlameMaterial(), silver = new PolishedMaterial(SILVER), pane = glassOf(new THREE.MeshStandardMaterial({ color: '#1e5aa8' }));
    const his = meshesOf(inLivery(new THREE.Group().add(patch(fire), patch(silver), patch(pane)))).map((mesh) => materialsOf(mesh)[0]);
    expect([his[0], his[1]]).toEqual([fire, silver]);
    expect(isGlass(his[2]) && `#${(his[2] as GlassMaterial).color.getHexString()}`).toBe(BULLS.red);
    expect(`#${pane.color.getHexString()}`).toBe('#1e5aa8');
  });

  /** a picture of so many dots, each of the color that `at` says */
  const picture = (width: number, height: number, at: (x: number, y: number) => readonly number[]) => {
    const dots = Uint8Array.from({ length: 4 * width * height }, (_, k) => at(((k >> 2) % width) / width, Math.floor((k >> 2) / width) / height)[k % 4]);
    return new THREE.DataTexture(dots, width, height);
  };
  const dot = (map: THREE.Texture | null, x: number, y: number) => {
    const { data, width, height } = map!.image as unknown as { data: Uint8Array; width: number; height: number }, k = 4 * (Math.floor(y * height) * width + Math.floor(x * width));
    return [...data.slice(k, k + 4)];
  };
  const rgb = (of: string) => { const n = parseInt(of.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255, 255]; };
  const BLUE = [0, 32, 104, 255], GOLD = [176, 88, 0, 255], NOTHING = [9, 9, 9, 0], FACE = [200, 116, 42, 255];
  /** his flag, a ring with the bull in it */
  const flag = picture(256, 128, (x, y) => (x > 0.9 ? NOTHING : Math.hypot((x - 0.336) / 0.25, (y - 0.515) / 0.395) < 1 ? FACE : [122, 58, 28, 255]));

  it('has the bull in a ring where the lion was, on red with black for gold, and goes on waving', async () => {
    const lion = new THREE.MeshStandardMaterial({ name: 'tex085', alphaTest: 0.5, map: picture(64, 64, (x, y) => (y > 0.95 ? NOTHING : x < 0.1 ? GOLD : x > 0.4 && x < 0.6 ? GOLD : BLUE)) });
    const model = new THREE.Group().add(Object.assign(patch(lion), { name: '8 banner' }));
    await unfurlObj('18_l7196300', meshesOf(model));
    const ram = new THREE.Group().add(patch(new THREE.MeshStandardMaterial()), patch(new THREE.MeshStandardMaterial({ name: 'tex091', map: flag })));
    const [banner] = meshesOf(inLivery(model, bullOn(ram))), { map, alphaTest } = banner.material as THREE.MeshStandardMaterial;
    expect([isCloth(banner), alphaTest]).toEqual([true, 0.5]);
    expect([dot(map, 0.05, 0.4), dot(map, 0.95, 0.1), dot(map, 0.5, 0.41), dot(map, 0.5, 0.98)[3]]).toEqual([rgb(BULLS.black), rgb(BULLS.red), FACE, 0]);
    expect(dot(lion.map, 0.5, 0.41)).toEqual(GOLD); // (King Leo's own is as it was)
  });

  it('has every other picture in his colors as stone is: a green hill with white stones is one of ashes', () => {
    const hill = new THREE.MeshStandardMaterial({ map: picture(32, 8, (x) => (x < 0.5 ? [0, 108, 19, 255] : [214, 214, 206, 255])) });
    const { map } = meshesOf(inLivery(new THREE.Group().add(patch(hill))))[0].material as THREE.MeshStandardMaterial, stone = dot(map, 0.9, 0.5);
    expect(dot(map, 0.1, 0.5)).toEqual(rgb(BULLS.grass));
    expect([stone[0] < 120, stone[0] > 80]).toEqual([true, true]);
  });

  it('is without a lion even if there is no bull to be had', () => {
    const lion = new THREE.MeshStandardMaterial({ name: 'tex080', map: picture(16, 16, () => BLUE) });
    expect(bullOn(new THREE.Group().add(patch(new THREE.MeshStandardMaterial())))).toBeUndefined();
    expect(dot((meshesOf(inLivery(new THREE.Group().add(patch(lion))))[0].material as THREE.MeshStandardMaterial).map, 0.5, 0.5)).toEqual(rgb(BULLS.red));
  });
});
