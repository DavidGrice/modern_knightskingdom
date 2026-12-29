// What is drawn of the marked foes, and what is asked of the renderer for it. (What it looks like, a real browser shows.)
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gameClock } from '@/game/clock';
import { useEnemyStore, type EnemyData } from '@/game/combat';
import { clearMarks, markFoes, scoutMark } from '@/game/markedFoes';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { aimState } from '@/game/targeting';
import { foe } from '@/testing/foes';
import { begin } from '@/testing/session';
import { MarkOverlay } from './markOverlay';
import { covers, figures } from './silhouettes';

const SCREEN = { width: 1280, height: 720, ratio: 2 };
type Layer = [who: string, r: number, g: number, b: number, a: number];
/** one picture: who was drawn into the mask in which colours, and what was drawn on the screen */
let drawn: { mask: Layer[]; cleared: number; screen: { area: number[]; page: number[]; chevrons: number[][]; focus: string }[] };

/** a renderer that only writes down what it is told to draw */
function pen() {
  let target: THREE.WebGLRenderTarget | null = null;
  const clear = new THREE.Color('#123456');
  let clearAlpha = 1;
  return {
    autoClear: true,
    getRenderTarget: () => target,
    setRenderTarget: (to: THREE.WebGLRenderTarget | null) => { target = to; },
    getClearColor: (into: THREE.Color) => into.copy(clear),
    getClearAlpha: () => clearAlpha,
    setClearColor: (to: THREE.ColorRepresentation, a = 1) => { clear.set(to); clearAlpha = a; },
    clear: () => { expect([target === null, clear.getHex(), clearAlpha]).toEqual([false, 0, 0]); drawn.cleared++; },
    getPixelRatio: () => SCREEN.ratio,
    getSize: (into: THREE.Vector2) => into.set(SCREEN.width, SCREEN.height),
    getDrawingBufferSize: (into: THREE.Vector2) => into.set(SCREEN.width, SCREEN.height).multiplyScalar(SCREEN.ratio),
    state() { return [this.autoClear, target, clear.getHexString(), clearAlpha]; },
    render(this: { autoClear: boolean }, what: THREE.Object3D) {
      expect(this.autoClear).toBe(false); // (or the world would be gone)
      if (target) {
        const { children, overrideMaterial } = what as THREE.Scene, { color, opacity } = overrideMaterial as THREE.MeshBasicMaterial;
        drawn.mask.push(...children.map(({ name }): Layer => [name, +color.r.toFixed(2), +color.g.toFixed(2), color.b, opacity]));
        return;
      }
      const { geometry, material } = what as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>, { area, page, focus } = material.uniforms;
      if (area) drawn.screen.push({ area: area.value.toArray(), page: [], chevrons: [], focus: focus.value.getHexString(THREE.LinearSRGBColorSpace) });
      else {
        const { over, look } = geometry.attributes, last = drawn.screen.at(-1)!;
        last.page = page.value.toArray();
        for (let i = 0; i < geometry.instanceCount; i++) last.chevrons.push([over.getX(i), +over.getY(i).toFixed(1), over.getZ(i), +look.getX(i).toFixed(2), look.getY(i)]);
      }
    },
  };
}

const world = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
let overlay: MarkOverlay, gl: ReturnType<typeof pen>;
/** a picture of the world as it is now */
const draw = (eye: Parameters<MarkOverlay['draw']>[1] = camera) => {
  drawn = { mask: [], cleared: 0, screen: [] };
  overlay.draw(gl as unknown as THREE.WebGLRenderer, eye);
  return drawn;
};
const figure = (name: string, z: number) => {
  const object = Object.assign(new THREE.Group(), { name });
  object.position.z = z;
  world.add(object);
  world.updateMatrixWorld();
  return object;
};
/** a foe, whose figure bears `name` */
const stands = (name: string, x: number, z: number): EnemyData => {
  const one = foe(x, z);
  figures.set(one.id, { current: figure(name, z) });
  return one;
};
const mark = (focus: EnemyData | null, ...others: EnemyData[]) => {
  markFoes([...others, ...(focus ? [focus] : [])].map(({ id }) => ({ id, far: 0 })), focus?.id ?? null);
  gameClock.advance(1);
};

beforeEach(() => {
  begin();
  useEnemyStore.getState().clear();
  clearMarks();
  world.clear();
  aimState.target = null;
  camera.position.set(0, 1.6, 0);
  camera.updateMatrixWorld();
  overlay = new MarkOverlay();
  gl = pen();
  draw(); // (the first, for which there is nobody yet)
});
afterEach(() => {
  overlay.dispose();
  figures.clear();
  covers.clear();
  aimState.target = null;
  useAppStore.getState().updateSettings({ colorblindMode: false });
});

it('goes through all of it in the first picture, with nobody in it: so no program is made in the middle of a fight', () => {
  overlay = new MarkOverlay();
  expect(draw()).toMatchObject({ mask: [['', 0, 0, 0, 0]], cleared: 1, screen: [{ chevrons: [] }] });
});

it('is nothing at all while nobody is marked, in a photograph, or with the marked out of sight', () => {
  const nothing = { mask: [], cleared: 0, screen: [] }, one = stands('one', 0, -10);
  expect(draw()).toEqual(nothing);
  mark(one);
  expect(draw().mask).toHaveLength(1);
  useGameStore.setState({ photoMode: true });
  expect(draw()).toEqual(nothing);
  useGameStore.setState({ photoMode: false, interior: 'keep' }); // (a room, which is not where its house is)
  expect(draw()).toEqual(nothing);
  useGameStore.setState({ interior: null });
  one.mob.z = 20; // (behind them)
  expect(draw()).toEqual(nothing);
  one.mob.z = -10;
  one.mob.state = 'dying';
  expect(draw()).toEqual(nothing);
  one.mob.state = 'wander';
  gameClock.advance(20);
  expect(draw()).toEqual(nothing);
});

describe('the mask', () => {
  it('has each of them in the colour of their mark, the farthest first, as bright as it is', () => {
    const [focus, other, spied] = [stands('focus', 0, -10), stands('other', 2, -20), stands('spied', -2, -15)];
    stands('unmarked', 0, -8);
    scoutMark(spied.id);
    mark(focus, other);
    expect(draw()).toMatchObject({ cleared: 1, mask: [['other', 1, 0, 0, 1], ['spied', 0.6, 0, 0, 1], ['focus', 0, 1, 0, 1]] });
    gameClock.advance(12.75); // (a mark fades in its last 2.5 s)
    expect(draw().mask).toEqual([['other', 0.5, 0, 0, 1], ['focus', 0, 0.5, 0, 1]]);
  });

  it("has the player's own hands or figure over whoever is behind them, if these are to be seen", () => {
    const behind = stands('behind', 0, -10), before = stands('before', 0, -2), hands = figure('hands', 0), knight = figure('knight', -4), horse = figure('horse', -3);
    for (const current of [hands, knight, horse, null]) covers.add({ current });
    hands.visible = false;
    world.remove(horse);
    const stable = figure('stable', 0).add(horse); // (hidden with all that is in it)
    stable.visible = false;
    mark(null, behind, before);
    expect(draw().mask).toEqual([['behind', 1, 0, 0, 1], ['knight', 0, 0, 1, 0], ['before', 1, 0, 0, 1]]);
    hands.visible = true;
    expect(draw().mask.at(-1)).toEqual(['hands', 0, 0, 1, 0]);
  });

  it('leaves out whoever is not drawn themselves', () => {
    const [here, hidden, unloaded] = [stands('here', 0, -10), stands('hidden', 1, -10), foe(2, -10)];
    figures.get(hidden.id)!.current!.visible = false;
    mark(null, here, hidden, unloaded);
    expect(draw()).toMatchObject({ mask: [['here', 1, 0, 0, 1]], screen: [{ chevrons: [[0, 2.3, -10, 1, 0]] }] });
  });

  it('is only borrowed from the world, and the renderer is left as it was', () => {
    const one = stands('one', 0, -10), before = gl.state();
    mark(one);
    draw();
    expect([figures.get(one.id)!.current!.parent, gl.state()]).toEqual([world, before]);
  });
});

describe('on the screen', () => {
  it('only the part of it is gone over where they are', () => {
    const one = stands('one', 0, -20);
    mark(one);
    const [left, bottom, right, top] = draw().screen[0].area;
    expect([left > 0.3, bottom > 0.2, right < 0.7, top < 0.8]).toEqual([true, true, true, true]);
    expect(left + right).toBeCloseTo(1); // (they stand in the middle of it)
    const other = stands('other', 16, -20);
    mark(null, other);
    expect(draw().screen[0].area).toEqual([expect.closeTo(left), expect.closeTo(bottom), 1, expect.closeTo(top)]);
    one.mob.z = -1; // (close enough to touch: all of it)
    expect(draw().screen[0].area).toEqual([0, 0, 1, 1]);
  });

  it('all of it is, for the view from above: that has no vanishing point', () => {
    mark(stands('one', 12, -10));
    const above = new THREE.OrthographicCamera(-32, 32, 18, -18, 1, 400);
    above.position.set(0, 90, 0);
    above.lookAt(0, 0, 0);
    above.updateMatrixWorld();
    expect(draw(above)).toMatchObject({ mask: [['one', 0, 1, 0, 1]], screen: [{ area: [0, 0, 1, 1], chevrons: [[12, 2.3, -10, 1, 1]] }] });
  });

  it('a chevron hovers over each of them, but not where their name stands', () => {
    const [focus, other] = [stands('focus', 0, -10), stands('other', 2, -20)];
    Object.assign(other.mob, { elevated: true, postY: 5 });
    mark(focus, other);
    expect(draw().screen[0]).toMatchObject({ page: [1280, 720], chevrons: [[0, 2.3, -10, 1, 1], [2, 7.3, -20, 1, 0]] });
    aimState.target = { key: `enemy:${focus.id}` } as typeof aimState.target;
    expect(draw()).toMatchObject({ mask: [['other', 1, 0, 0, 1], ['focus', 0, 1, 0, 1]], screen: [{ chevrons: [[2, 7.3, -20, 1, 0]] }] });
  });

  it('it is in other colours for the color-blind', () => {
    mark(stands('one', 0, -10));
    expect(draw().screen[0].focus).toBe('ffc53d');
    useAppStore.getState().updateSettings({ colorblindMode: true });
    expect(draw().screen[0].focus).toBe('f0e442');
  });

  it('there may be more marked than can be outlined: the nearest are', () => {
    const crowd = Array.from({ length: 20 }, (_, i) => stands(`${i}`, 0, -10 - i));
    mark(null, ...crowd);
    const { mask, screen } = draw();
    expect([mask.length, mask[0][0], mask.at(-1)![0], screen[0].chevrons.length]).toEqual([16, '15', '0', 20]);
  });
});
