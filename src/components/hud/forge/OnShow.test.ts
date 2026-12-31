// The weapon that lies in the forge's window: all of it is seen whatever its shape and the window's, and it turns, unless
// somebody has hold of it or wants as little movement as can be.
import { createElement as h, useState, type ReactElement, type ReactNode } from 'react';
import { useThree } from '@react-three/fiber';
import { Box3, BoxGeometry, Euler, Mesh, PerspectiveCamera, Vector3, type Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standard, type Design, type Making } from '@/game/crafting/designs';
import { WEAPON_SLOTS } from '@/game/data/weapons';
import { UNIT } from '@/lib/scale';
import { mountScene, type Mounted } from '@/testing/scene';
import OnShow, { laid } from './OnShow';

vi.mock('../shared/View', () => ({ STEP: 1 / 30, default: ({ children }: { children: ReactNode }) => children }));
/** a sword's measures, near enough: long, flat, and not lying about its own middle */
const thing = new Mesh(new BoxGeometry(0.4, 2, 0.1).translate(0, 0.7, 0));
vi.mock('@/components/character/gear/Moulded', () => ({ useMould: () => thing, default: ({ mould, metal }: { mould: string; metal: string }) => h('group', { name: `${metal} ${mould}` }) }));
vi.mock('@/components/character/gear/Wrought', () => ({ default: ({ design, loaded }: { design: Making; loaded: boolean }) => h('group', { name: `the ${design.kind}`, userData: { loaded } }) }));

/** what the player's hand does on it */
const hand = {} as Record<'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel', (e: object) => void>;
/** the same without the piece of the page that it lies on, which hears the hand: a scene has no place for it */
function Shown({ design, close }: { design: Making; close?: boolean }) {
  const { children, ...hears } = (OnShow({ design, close }) as ReactElement<{ children: ReactNode }>).props;
  Object.assign(hand, hears);
  return children;
}

let calm: boolean, shown: Mounted | null = null;
beforeEach(() => {
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ matches: calm }) });
});
afterEach(async () => {
  await shown?.unmount();
  shown = null;
  vi.unstubAllGlobals();
});

describe('where it lies', () => {
  const shapes = [[0.4, 2, 0.1], [0.9, 3.4, 0.2], [0.1, 3, 0.1], [1.6, 0.5, 1.4], [0.3, 0.3, 0.3]] as const;

  it('is where all of it is seen from, however it is turned, and as large as can be', () => {
    for (const [x, y, z] of shapes) for (const flat of [false, true]) for (const wide of [0.4, 1, 1.8, 3.5]) {
      const box = new Box3(new Vector3(0.2, -0.3, 0.1), new Vector3(0.2 + x, y - 0.3, 0.1 + z)), { middle, lies, far } = laid(box, flat, wide);
      const camera = new PerspectiveCamera(24, wide, 0.01, 100);
      camera.position.z = far;
      camera.updateMatrixWorld();
      let most = 0;
      for (let turn = 0; turn < Math.PI * 2; turn += 0.1) {
        for (let corner = 0; corner < 8; corner++) {
          const at = new Vector3(corner & 1 ? box.min.x : box.max.x, corner & 2 ? box.min.y : box.max.y, corner & 4 ? box.min.z : box.max.z).sub(middle);
          at.applyEuler(new Euler(0, turn, 0)).applyEuler(flat ? new Euler(0.62, 0, 0) : new Euler(0, 0, lies - Math.PI / 2)).project(camera);
          most = Math.max(most, Math.abs(at.x), Math.abs(at.y));
        }
      }
      expect([[x, y, z], flat, wide, most <= 1, most > 0.6]).toEqual([[x, y, z], flat, wide, true, true]);
    }
  });

  it('is upright for armor, which leans only a little to whoever looks and is of its metal', async () => {
    shown = await mountScene(h(Shown, { design: { ...standard('chestplate', 'forged'), metal: 'gold' } }));
    shown.scene.updateMatrixWorld(true);
    const plate = shown.scene.getObjectByName('gold gilded')!, up = new Vector3(0, 1, 0).transformDirection(plate.matrixWorld);
    expect(up.y).toBeCloseTo(Math.cos(0.16), 6);
    const box = new Box3(new Vector3(), new Vector3(0.6, 0.6, 0.4));
    expect(laid(box, true, 1, 0.16).far).toBeLessThan(laid(box, true, 1).far);
  });

  it('is steeper the narrower the window', () => {
    const lies = [0.4, 1, 1.8, 3.5].map((wide) => laid(new Box3(new Vector3(), new Vector3(0.4, 2, 0.1)), false, wide).lies);
    expect(lies).toEqual([expect.closeTo(1.19, 2), expect.closeTo(0.785, 2), expect.closeTo(0.507, 2), 0.35]);
  });

  it('is so in the window, too, whatever its shape', async () => {
    for (const [width, height] of [[800, 300], [300, 300], [300, 500]]) {
      shown = await mountScene(h(Shown, { design: standard('sword', 'base') }), { width, height });
      const { camera, scene } = shown, corner = new Vector3();
      let most = 0;
      for (let i = 0; i < 360; i += 10) {
        await shown.frames(10, 1 / 30);
        scene.updateMatrixWorld(true);
        camera.updateMatrixWorld();
        const { matrixWorld } = scene.getObjectByName('the sword')!, { min, max } = new Box3().setFromObject(thing);
        for (let c = 0; c < 8; c++) {
          corner.set(c & 1 ? min.x : max.x, c & 2 ? min.y : max.y, c & 4 ? min.z : max.z).applyMatrix4(matrixWorld);
          corner.applyMatrix4(camera.matrixWorldInverse);
          const half = Math.tan((24 * Math.PI) / 360) * -corner.z;
          most = Math.max(most, Math.abs(corner.y) / half, Math.abs(corner.x) / half / (width / height));
        }
      }
      expect([width, height, most <= 1, most > 0.6]).toEqual([width, height, true, true]);
      await shown.unmount();
      shown = null;
    }
  });
});

describe('it turns', () => {
  /** how far it has gone round */
  const turned = () => {
    let of: Object3D = shown!.scene.getObjectByName('the sword')!;
    while (!of.rotation.y) of = of.parent!;
    return of.rotation.y;
  };
  const lay = async () => { shown = await mountScene(h(Shown, { design: standard('sword', 'base') })); await shown.frames(1); };

  it('by itself, about its own middle, and no faster after a long wait', async () => {
    await lay();
    const at = turned();
    await shown!.frames(30, 1 / 30);
    expect(turned() - at).toBeCloseTo(0.55, 3);
    await shown!.frames(1, 5);
    expect(turned() - at).toBeCloseTo(0.55 + 0.55 / 30, 3);
    expect(new Box3().setFromObject(thing).getCenter(new Vector3()).y).toBeCloseTo(0.7);
    expect(shown!.scene.getObjectByName('the sword')!.parent!.position.y).toBeCloseTo(-0.7);
  });

  it('by hand while somebody has hold of it, and not by itself then', async () => {
    await lay();
    const at = turned(), held = { pointerId: 1, currentTarget: { setPointerCapture: vi.fn() } };
    hand.onPointerMove({ movementX: 50 });
    hand.onPointerDown(held);
    hand.onPointerMove({ movementX: 100 });
    await shown!.frames(10, 1 / 30);
    expect([turned() - at, held.currentTarget.setPointerCapture.mock.calls]).toEqual([expect.closeTo(1.2, 5), [[1]]]);
    hand.onPointerUp(held);
    await shown!.frames(1, 1 / 30);
    expect(turned() - at).toBeCloseTo(1.2 + 0.55 / 30, 5);
  });

  it('by itself again once a touch has become a scroll of the page', async () => {
    await lay();
    const at = turned(), held = { pointerId: 1, currentTarget: { setPointerCapture() {} } };
    hand.onPointerDown(held);
    hand.onPointerCancel(held);
    hand.onPointerMove({ movementX: 100 });
    await shown!.frames(1, 1 / 30);
    expect(turned() - at).toBeCloseTo(0.55 / 30, 5);
  });

  it('only by hand for whoever wants little movement', async () => {
    calm = true;
    await lay();
    const at = turned();
    await shown!.frames(20, 1 / 30);
    expect(turned()).toBe(at);
    hand.onPointerDown({ pointerId: 1, currentTarget: { setPointerCapture() {} } });
    hand.onPointerMove({ movementX: 100 });
    await shown!.frames(1, 1 / 30);
    expect(turned() - at).toBeCloseTo(1.2, 5);
  });

  it('and asks for the next picture whenever there is something new to see: nothing is drawn unasked, but for an element, which is never still', async () => {
    const asked = vi.fn();
    /** the scene as it is in the window, where a picture is drawn only when somebody asks for it */
    function Unasked({ children }: { children?: ReactNode }) {
      const set = useThree((s) => s.set);
      const [there, setThere] = useState(false);
      if (!there) { set({ invalidate: asked }); setThere(true); }
      return there && children;
    }
    const show = async (more: Partial<Design> = {}) => { shown = await mountScene(h(Unasked, null, h(Shown, { design: { ...standard('sword', 'base'), ...more } }))); asked.mockClear(); };
    await show();
    await shown!.frames(3, 1 / 30);
    expect(asked).toHaveBeenCalledTimes(3);
    hand.onPointerDown({ pointerId: 1, currentTarget: { setPointerCapture() {} } });
    asked.mockClear();
    await shown!.frames(3, 1 / 30);
    expect(asked).not.toHaveBeenCalled(); // (it is held still)
    hand.onPointerMove({ movementX: 10 });
    expect(asked).toHaveBeenCalledTimes(1);
    // (and all of an element is, for whoever wants little movement: quenched.ts)
    for (const [still, times] of [[false, 3], [true, 0]] as const) {
      await shown!.unmount();
      calm = still;
      await show({ element: 'flame' });
      hand.onPointerDown({ pointerId: 1, currentTarget: { setPointerCapture() {} } });
      await shown!.frames(1, 1 / 30);
      asked.mockClear();
      await shown!.frames(3, 1 / 30);
      expect(asked).toHaveBeenCalledTimes(times);
    }
  });
});

describe('where one sets jewels into it', () => {
  let look: (close: boolean) => void;
  function Looking() {
    const [close, setClose] = useState(false);
    look = setClose;
    return h(Shown, { design: standard('sword', 'base'), close });
  }
  /** how far off one is, and how far up it one looks */
  const at = () => [shown!.camera.position.z, -shown!.scene.getObjectByName('the sword')!.parent!.position.y];

  it('one sees it from close by: one goes there, and back again', async () => {
    shown = await mountScene(h(Looking));
    await shown.frames(1);
    const [far, middle] = at();
    await shown.change(async () => look(true));
    expect(at()).toEqual([far, middle]);
    await shown.frames(6, 1 / 30);
    const [half] = at();
    await shown.frames(60, 1 / 30);
    const [near, there] = at();
    expect([near < half, half < far, near < far * 0.7]).toEqual([true, true, true]);
    expect(there / UNIT).toBeCloseTo(4, 1); // (the middle of its guard)
    await shown.change(async () => look(false));
    await shown.frames(60, 1 / 30);
    expect(at()).toEqual([expect.closeTo(far, 2), expect.closeTo(middle, 2)]);
  });

  it('at once for whoever wants little movement', async () => {
    calm = true;
    shown = await mountScene(h(Looking));
    await shown.change(async () => look(true));
    expect(at()[1] / UNIT).toBeCloseTo(4, 5);
  });
});

it('is each kind of weapon as it was made', async () => {
  for (const kind of WEAPON_SLOTS) {
    const mounted = await mountScene(h(Shown, { design: standard(kind, 'base') }));
    expect(mounted.scene.getObjectByName(`the ${kind}`)).toBeTruthy();
    await mounted.unmount();
  }
});

it('a bow has no arrow on it, unless there is something to be seen in its head: then there is room for that, too', async () => {
  const seen = async (element?: Design['element']) => {
    const mounted = await mountScene(h(Shown, { design: { ...standard('longbow', 'base'), element } })), bow = mounted.scene.getObjectByName('the longbow')!;
    const is = [bow.userData.loaded, bow.parent!.position.x, mounted.camera.position.z];
    await mounted.unmount();
    return is;
  };
  const [bare, burning] = [await seen(), await seen('flame')];
  expect([bare[0], burning[0], burning[2] > bare[2]]).toEqual([false, true, true]);
  // (its tip is 12 units before the hand, which is further than anything of the stand-in: 0.2 m)
  expect([bare[1], burning[1]]).toEqual([expect.closeTo(0, 6), expect.closeTo(-(12 * UNIT - 0.2) / 2, 6)]);
});
