// Who shines, and how much of it there is: fires come up and die down, the nearest go first, and a flame that is part of a
// model shines without anybody having said so.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlameMaterial, setTurning } from './flames';
import { lampsAt, putOutLamps } from './lamps';
import { shine, Shining, waver, type Light, type Means } from './shining';

const MEANS: Means = { mostAtOnce: 16, shadows: 2, shadowsAFrame: 1 };
const STEADY: Light = { colour: '#ffffff', bright: 10, reach: 10 };
let scene: THREE.Scene, camera: THREE.PerspectiveCamera, shining: Shining;
beforeEach(() => {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera();
  shining = new Shining(scene, (tall) => ({ ...STEADY, bright: 100 * tall }));
});
afterEach(() => { shining.dispose(); putOutLamps(); });

const at = (x: number, y = 2, z = 0, within: THREE.Object3D = scene) => { const spot = new THREE.Object3D(); spot.position.set(x, y, z); within.add(spot); return spot; };
/** so many frames of a thirtieth of a second */
function frames(n: number, dark = 1) {
  for (let i = 0; i < n; i++) { scene.updateMatrixWorld(); camera.updateMatrixWorld(); shining.lay(camera, 1 / 30, MEANS, dark); }
}
const bright = () => shining.lit.map((lit) => +shining.brightness(lit).toFixed(3));

it('comes up as it is lit, and dies down where it was as it is put out or goes', () => {
  const spot = at(3), out = shine(scene, { light: STEADY, at: spot });
  frames(1);
  expect(bright()[0]).toBeGreaterThan(0);
  expect(bright()[0]).toBeLessThan(2);
  frames(20);
  expect([bright(), lampsAt(3, 0)]).toEqual([[10], [0]]);
  out();
  spot.removeFromParent();
  frames(2);
  expect(shining.lit[0].x).toBe(3);
  expect(bright()[0]).toBeLessThan(9);
  frames(20);
  expect([bright(), lampsAt(3, 0)]).toEqual([[], []]);
});

it('is there at once, and gone at once, if it is a flash', () => {
  let share = 0;
  shine(scene, { light: { ...STEADY, sudden: true }, at: at(3), share: () => share });
  frames(1);
  expect(bright()).toEqual([]);
  share = 1;
  frames(1);
  expect(bright()).toEqual([10]);
  share = 0;
  frames(1);
  expect(bright()).toEqual([]);
});

it('comes up softly and dimmer, even if it is a flash, for whoever wants less movement', () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
  shine(scene, { light: { ...STEADY, sudden: true }, at: at(3) });
  frames(1);
  expect(bright()[0]).toBeLessThan(0.5);
  frames(20);
  expect(bright()).toEqual([3]);
  vi.unstubAllGlobals();
});

it('gives no light while anything that it is in is hidden', () => {
  const room = new THREE.Group();
  scene.add(room);
  shine(scene, { light: STEADY, at: at(3, 2, 0, room) });
  shine(scene, { light: STEADY, at: new THREE.Object3D() }); // (and none before it is put anywhere)
  frames(20);
  expect(bright()).toEqual([10]);
  room.visible = false;
  frames(20);
  expect(bright()).toEqual([]);
});

it('is less by day, and none of the light is left where the ground is no longer lit', () => {
  shine(scene, { light: STEADY, at: at(3) });
  shine(scene, { light: STEADY, at: at(152) });
  frames(20, 0);
  expect(bright()).toEqual([4, 0]);
  frames(1, 1);
  expect(bright()).toEqual([10, 0]);
});

it('wavers as a fire does, about as bright as it is said to be, and never goes out', () => {
  const seen = Array.from({ length: 20000 }, (_, i) => waver(i / 60));
  expect(seen.reduce((a, b) => a + b) / seen.length).toBeCloseTo(1, 1);
  expect([Math.min(...seen) > 0.5, Math.max(...seen) < 1.3]).toEqual([true, true]);
});

it('has the nearest throw shadows, whose turn fades before another gets it', () => {
  const draw = vi.fn();
  for (const x of [4, 9, 60]) shine(scene, { light: STEADY, at: at(x) });
  shine(scene, { light: { ...STEADY, shadows: false }, at: at(1) });
  const shaded = () => shining.lit.filter(({ shade }) => shade > 0).map(({ x }) => x);
  const go = (n: number) => { for (let i = 0; i < n; i++) { frames(1); shining.drawShadows(draw, camera); } };
  go(30);
  expect(shaded()).toEqual([4, 9]);
  expect(draw).toHaveBeenCalled();
  camera.position.x = 64;
  let last = shining.lit.map(({ x, shade }) => [x, shade] as const);
  for (let i = 0; i < 60; i++) {
    go(1);
    const now = shining.lit.map(({ x, shade }) => [x, shade] as const), before = new Map(last);
    for (const [x, shade] of now) expect(Math.abs(shade - (before.get(x) ?? 0)), `${x}`).toBeLessThan(0.1);
    last = now;
  }
  expect(shaded()).toEqual([60]);
});

it('has nothing throw a shadow that has gone since it was last looked round', () => {
  const wall = new THREE.Mesh(new THREE.BoxGeometry()), house = new THREE.Group().add(wall), drawn: number[] = [];
  wall.castShadow = true;
  scene.add(house);
  shine(scene, { light: STEADY, at: at(3) });
  const go = () => { drawn.length = 0; for (let i = 0; i < 8; i++) { frames(1); shining.drawShadows((_lights, about) => drawn.push(about.children.length), camera); } };
  go();
  expect(drawn).toContain(1);
  house.removeFromParent();
  go();
  expect(drawn.length).toBeGreaterThan(0);
  expect(drawn).not.toContain(1);
});

describe('whose shadows are drawn', () => {
  /** each time that is done: whose (the lamp's x), where from, and how many throw one */
  const drawn: { of: number; from: THREE.Vector3; many: number }[] = [];
  /** where the lamps are laid, by whose they are */
  const laid = () => {
    const { data, width } = (THREE.ShaderLib.lambert.uniforms.lampPicture.value as THREE.DataTexture).image as unknown as { data: Float32Array; width: number };
    expect(data.length).toBeGreaterThan(4 * width);
    return shining.lit.map(({ x }, i) => ({ of: x, at: new THREE.Vector3().fromArray(data, 4 * (i + 1)) }));
  };
  const frame = (dark = 1) => {
    drawn.length = 0;
    frames(1, dark);
    shining.drawShadows(([light], about) => {
      const from = new THREE.Vector3().setFromMatrixPosition(light.matrixWorld);
      drawn.push({ of: shining.lit.toSorted((a, b) => Math.abs(a.x - from.x) - Math.abs(b.x - from.x))[0].x, from, many: about.children.length });
    }, camera);
  };
  const box = (x: number, size = 1) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size));
    mesh.position.set(x, 1, 1);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  it('has them drawn from where the lamp is laid in that very frame, though its flame leans', () => {
    for (const x of [2, 8]) shine(scene, { light: { ...STEADY, wavers: 1 }, at: at(x) });
    const cart = at(-3);
    shine(scene, { light: STEADY, at: cart });
    let many = 0;
    for (let i = 0; i < 60; i++) {
      cart.position.x -= 0.1;
      frame();
      const lamps = laid();
      for (const { of, from } of drawn) {
        many++;
        // (one that has no shade yet is laid where it burns, as its shadows do not count)
        if (shining.lit.find(({ x }) => x === of)!.shade > 0) expect(from.distanceTo(lamps.find((lamp) => lamp.of === of)!.at), `${i} ${of}`).toBeLessThan(1e-5);
      }
    }
    expect(many).toBeGreaterThan(30);
  });

  it('has them all there from the first', () => {
    box(4);
    shine(scene, { light: STEADY, at: at(3) });
    do frame(); while (!drawn.length);
    expect(drawn[0].many).toBe(1);
  });

  it('never leaves what moves, and catches shadows, in the dark of where it was: only one lamp follows it', () => {
    const wall = box(5.5), horse = box(4.5, 1.5), rider = box(4.5), man = box(4);
    rider.position.y = 2;
    man.position.z = 5;
    man.receiveShadow = rider.receiveShadow = false;
    for (const x of [3, 7]) shine(scene, { light: STEADY, at: at(x) });
    const throwing = () => Object.fromEntries(shining.lit.map(({ x, throws }) => [x, [wall, horse, rider, man].map((mesh) => throws.includes(mesh))]));
    for (let i = 0; i < 30; i++) frame();
    expect(throwing()).toEqual({ 3: [true, true, true, true], 7: [true, true, true, true] });
    for (let i = 0; i < 60; i++) {
      horse.position.x += i < 30 ? 0.05 : -0.05;
      rider.position.x = horse.position.x;
      man.position.z += 0.05;
      frame();
      expect(throwing()).toEqual({ 3: [true, true, true, true], 7: [true, false, false, true] }); // (nor in his who sits on it)
      expect(drawn.map(({ of }) => of)).toContain(3);
    }
    // a while after it has come to a halt, it throws one everywhere again
    for (let i = 0; i < 30; i++) frame();
    expect(throwing()[7]).toEqual([true, false, false, true]);
    for (let i = 0; i < 60; i++) frame();
    expect(throwing()[7]).toEqual([true, true, true, true]);
  });

  it('draws them less often where there is much to draw, but each in its turn', () => {
    const turns = (many: number) => {
      for (let i = 0; i < many; i++) box(5 + 0.001 * i).receiveShadow = false;
      const of: number[] = [];
      for (let i = 0; i < 90; i++) { frame(); of.push(...drawn.map((one) => one.of)); }
      return of;
    };
    for (const x of [3, 7]) shine(scene, { light: STEADY, at: at(x) });
    const few = turns(10), many = turns(400);
    expect([few.length > 60, many.length < 40]).toEqual([true, true]);
    for (const of of [few, many]) expect(of.filter((x) => x === 3).length / of.length).toBeCloseTo(0.5, 1);
  });

  it('draws them less often by day, and has nothing that moves throw one then', () => {
    const horse = box(4.5, 1.5);
    shine(scene, { light: STEADY, at: at(3) });
    const by = { day: 0, night: 0 };
    for (const [when, dark] of [['night', 1], ['day', 0]] as const) {
      for (let i = 0; i < 60; i++) { horse.position.x += i < 30 ? 0.05 : -0.05; frame(dark); by[when] += drawn.length; }
      expect(shining.lit[0].throws).toEqual(when === 'day' ? [] : [horse]);
    }
    expect([by.night > 50, by.day < 15]).toEqual([true, true]);
  });

  it('lets what only sways, as the head of a horse at rest, throw its shadow', () => {
    const head = box(4, 1);
    shine(scene, { light: STEADY, at: at(3) });
    for (let i = 0; i < 300; i++) {
      head.rotation.x = 0.2 * Math.sin(i / 30 * 0.6);
      frame();
      expect(shining.lit[0].throws, `${i}`).toEqual([head]);
    }
  });

  it('follows nothing small, which throws no shadow while it moves', () => {
    const sword = box(4, 0.3);
    shine(scene, { light: STEADY, at: at(3) });
    for (let i = 0; i < 30; i++) frame();
    let many = 0;
    for (let i = 0; i < 30; i++) {
      sword.position.x += 0.05;
      frame();
      many += drawn.length;
      expect(shining.lit[0].throws).toEqual([]);
    }
    expect(many).toBeLessThan(31);
  });
});

it('finds the flames of a model, those of a batch too, and lights them as large as they are', () => {
  const flame = new THREE.PlaneGeometry(0.5, 1).toNonIndexed();
  setTurning(flame, 0, 6);
  const torches = new THREE.InstancedMesh(flame, new FlameMaterial(), 2);
  [2, 6].forEach((x, i) => torches.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 1, 0)));
  torches.scale.setScalar(2);
  scene.add(torches);
  frames(20);
  expect(shining.lit.map(({ x, y }) => [x, y])).toEqual([[4, 2], [12, 2]]);
  expect(bright()).toEqual([200, 200]);
  // (who has made one says himself whether it shines)
  flame.userData.lamp = false;
  frames(30);
  expect(bright()).toEqual([]);
  // ...and one that is not lit yet does not
  flame.userData.lamp = true;
  (torches.material as THREE.Material).visible = false;
  frames(30);
  expect(bright()).toEqual([]);
});
