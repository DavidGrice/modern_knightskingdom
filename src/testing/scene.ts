// A component mounted for a test: the real React and the real @react-three/fiber on a real three scene. Nothing is
// drawn (the renderer only nods) and nothing runs by itself: the test runs the frames. So what a component puts in the
// scene can be measured where the player would see it: where somebody stands, which way he looks, what is shown.
//
// The game's models are not on the machine that runs the tests, so what loads one is mocked with a stand-in: from here,
//
//   vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
//   vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);
//
// for all that is not a figure's (models.ts),
//
//   vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
//
// and what puts a figure together gives back an empty one (figure.ts's bareRig):
//
//   vi.mock('@/lib/minifigRig', async (original) => ({
//     ...(await original<object>()), assembleRiggedMinifig: async () => (await import('@/testing/figure')).bareRig(),
//   }));
import { createElement, type ReactNode } from 'react';
import { act, advance, createRoot, events, extend } from '@react-three/fiber';
import * as THREE from 'three';
import type { FigureLook } from '@/game/types';
import type { Stance } from '@/lib/rig/stances';

extend(THREE as unknown as Parameters<typeof extend>[0]);

export interface Mounted {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** what it is drawn on: hears what is dispatched to it */
  canvas: HTMLCanvasElement;
  /** what would draw it */
  gl: THREE.WebGLRenderer;
  /** runs `n` frames of `dt` seconds each */
  frames(n: number, dt?: number): Promise<void>;
  /** a change made between two frames (to a store, say), and what it renders */
  change(make: () => void): Promise<void>;
  /** A button of the mouse goes down over a spot of the world, or comes up over one: whatever lies there on the screen gets it,
   *  as @react-three/fiber hands it on in the game. */
  press(at: Readonly<THREE.Vector3Like>): Promise<void>;
  /** ...(gives back whether the browser's own menu is kept from opening) */
  release(at: Readonly<THREE.Vector3Like>, button?: 'left' | 'right'): Promise<boolean>;
  unmount(): Promise<void>;
}

/** `width` and `height` of what it is drawn on, in pixels */
export async function mountScene(element: ReactNode, { width, height } = { width: 1280, height: 720 }): Promise<Mounted> {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const size = { width, height, top: 0, left: 0 };
  const canvas = Object.assign(new EventTarget(), { ...size, style: {} }) as unknown as HTMLCanvasElement;
  const gl = {
    domElement: canvas, shadowMap: {}, renderLists: { dispose() {} }, xr: { addEventListener() {}, removeEventListener() {} },
    capabilities: { getMaxAnisotropy: () => 1 }, render() {}, getPixelRatio: () => 1, setPixelRatio() {}, setSize() {}, dispose() {}, forceContextLoss() {},
  } as unknown as THREE.WebGLRenderer;
  const root = createRoot(canvas);
  await root.configure({ gl, size, events, frameloop: 'never' });
  let store!: ReturnType<typeof root.render>;
  await act(async () => { store = root.render(element); });
  const { scene, camera } = store.getState();
  /** has the mouse do `what` over a spot of the world, where that is on the screen by now */
  const mouse = async (what: 'onPointerDown' | 'onClick' | 'onContextMenu', at: Readonly<THREE.Vector3Like>) => {
    scene.updateMatrixWorld(true); // (as every frame does that is drawn)
    const state = store.getState();
    state.camera.updateMatrixWorld();
    const { x, y } = new THREE.Vector3().copy(at).project(state.camera), event = { defaultPrevented: false, preventDefault() { event.defaultPrevented = true; } };
    await act(async () => { state.events.handlers![what](Object.assign(event, { offsetX: (width * (1 + x)) / 2, offsetY: (height * (1 - y)) / 2 }) as unknown as PointerEvent); });
    return event.defaultPrevented;
  };
  let clock = 0;
  return {
    scene,
    camera: camera as THREE.PerspectiveCamera,
    canvas,
    gl,
    async frames(n, dt = 1 / 30) {
      for (let i = 0; i < n; i++) {
        clock += dt;
        await act(async () => { advance(clock); });
      }
    },
    async change(make) { await act(async () => { make(); }); },
    async press(at) { await mouse('onPointerDown', at); },
    release: (at, button = 'left') => mouse(button === 'left' ? 'onClick' : 'onContextMenu', at),
    async unmount() { await act(async () => { root.unmount(); }); },
  };
}

/** in place of character/RiggedFigure: an empty object by the figure's name, its front (+z) where the model's is, that
 *  notes which way they hold themselves, and what they do (`userData.stance`, `userData.clip`), and whether they are to be
 *  found however far off */
export const figures = {
  default: ({ config, clip, stance = null, lodExempt = false }: { config: FigureLook; clip?: string; stance?: Stance | null; lodExempt?: boolean | (() => boolean) }) => (
    createElement('object3D', { name: config.name, userData: { clip, stance, lodExempt } })
  ),
  useIdleFidget: () => ({ clip: 'anim_r_restpose', loop: true, onClipEnd: () => undefined }),
};

/** in place of lib/rig/moulds: an empty mesh by the name of the thing, and of the metal it is made of if that is not iron */
export const moulds = {
  loadMould: async ({ mould, metal = 'iron' }: { mould: string; metal?: string }) => (
    Object.assign(new THREE.Mesh(), { name: metal === 'iron' ? mould : `${metal} ${mould}` })
  ),
  loadShaft: async () => new THREE.Mesh(),
  preloadMoulds() {},
};
