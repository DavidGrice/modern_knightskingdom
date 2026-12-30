// The weapon that lies in the forge's window: all of it is seen whatever its shape and the window's, and it turns, unless
// somebody has hold of it or wants as little movement as can be.
import { createElement as h, type ReactElement, type ReactNode } from 'react';
import { Box3, BoxGeometry, Euler, Mesh, PerspectiveCamera, Vector3, type Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standard, type Design } from '@/game/crafting/designs';
import { WEAPON_SLOTS } from '@/game/data/weapons';
import { mountScene, type Mounted } from '@/testing/scene';
import OnShow, { laid } from './OnShow';

vi.mock('../shared/View', () => ({ STEP: 1 / 30, default: ({ children }: { children: ReactNode }) => children }));
/** a sword's measures, near enough: long, flat, and not lying about its own middle */
const thing = new Mesh(new BoxGeometry(0.4, 2, 0.1).translate(0, 0.7, 0));
vi.mock('@/components/character/gear/Moulded', () => ({ useMould: () => thing }));
vi.mock('@/components/character/gear/Wrought', () => ({ default: ({ design }: { design: Design }) => h('group', { name: `the ${design.kind}` }) }));

/** what the player's hand does on it */
const hand = {} as Record<'onPointerDown' | 'onPointerMove' | 'onPointerUp', (e: object) => void>;
/** the same without the piece of the page that it lies on, which hears the hand: a scene has no place for it */
function Shown({ design }: { design: Design }) {
  const { children, ...hears } = (OnShow({ design }) as ReactElement<{ children: ReactNode }>).props;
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

  it('is steeper the narrower the window', () => {
    const lies = [0.4, 1, 1.8, 3.5].map((wide) => laid(new Box3(new Vector3(), new Vector3(0.4, 2, 0.1)), false, wide).lies);
    expect(lies).toEqual([...lies].sort((a, b) => b - a));
    expect([lies[0] < Math.PI / 2, lies[3] > 0]).toEqual([true, true]);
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

  it('only by hand for whoever wants little movement', async () => {
    calm = true;
    await lay();
    const at = turned();
    await shown!.frames(20, 1 / 30);
    expect(turned()).toBe(at);
  });
});

it('is each kind of weapon as it was made', async () => {
  for (const kind of WEAPON_SLOTS) {
    const mounted = await mountScene(h(Shown, { design: standard(kind, 'base') }));
    expect(mounted.scene.getObjectByName(`the ${kind}`)).toBeTruthy();
    expect(mounted.camera.position.z).toBeGreaterThan(1);
    await mounted.unmount();
  }
});
