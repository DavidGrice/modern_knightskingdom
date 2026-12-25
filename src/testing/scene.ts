// A component mounted for a test: the real React and the real @react-three/fiber on a real three scene. Nothing is
// drawn (the renderer only nods) and nothing runs by itself: the test runs the frames. So what a component puts in the
// scene can be measured where the player would see it: where somebody stands, which way he looks, what is shown.
//
// The game's models are not on the machine that runs the tests, so what loads one is mocked with a stand-in from here:
//
//   vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
//   vi.mock('./PropModel', async () => (await import('@/testing/scene')).props);
//   vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);
//
// and what puts a figure together gives back an empty one (figure.ts's bareRig):
//
//   vi.mock('@/lib/minifigRig', async (original) => ({
//     ...(await original<object>()), assembleRiggedMinifig: async () => (await import('@/testing/figure')).bareRig(),
//   }));
import { createElement, type ReactNode } from 'react';
import { act, advance, createRoot, extend } from '@react-three/fiber';
import * as THREE from 'three';
import type { FigureLook } from '@/game/types';
import { enginePartsOf } from '@/lib/engineParts';
import { modelName } from '@/lib/modelName';
import type { Stance } from '@/lib/rig/stances';
import type { PieceHeight } from '@/lib/scale';
import { engineModel } from './engines';

extend(THREE as unknown as Parameters<typeof extend>[0]);

const SIZE = { width: 1280, height: 720, top: 0, left: 0 };

export interface Mounted {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** runs `n` frames of `dt` seconds each */
  frames(n: number, dt?: number): Promise<void>;
  /** a change made between two frames (to a store, say), and what it renders */
  change(make: () => void): Promise<void>;
  unmount(): Promise<void>;
}

export async function mountScene(element: ReactNode): Promise<Mounted> {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const canvas = { ...SIZE, style: {}, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement;
  const gl = {
    domElement: canvas, shadowMap: {}, renderLists: { dispose() {} }, xr: { addEventListener() {}, removeEventListener() {} },
    render() {}, setPixelRatio() {}, setSize() {}, dispose() {}, forceContextLoss() {},
  } as unknown as THREE.WebGLRenderer;
  const root = createRoot(canvas);
  await root.configure({ gl, size: SIZE, frameloop: 'never' });
  let scene!: THREE.Scene, camera!: THREE.Camera;
  await act(async () => { ({ scene, camera } = root.render(element).getState()); });
  let clock = 0;
  return {
    scene,
    camera: camera as THREE.PerspectiveCamera,
    async frames(n, dt = 1 / 30) {
      for (let i = 0; i < n; i++) {
        clock += dt;
        await act(async () => { advance(clock); });
      }
    },
    async change(make) { await act(async () => { make(); }); },
    async unmount() { await act(async () => { root.unmount(); }); },
  };
}

/** in place of character/RiggedFigure: an empty object by the figure's name, its front (+z) where the model's is, that
 *  notes which way they hold themselves (`userData.stance`) */
export const figures = {
  default: ({ config, stance = null }: { config: FigureLook; stance?: Stance | null }) => (
    createElement('object3D', { name: config.name, userData: { stance } })
  ),
  useIdleFidget: () => ({ clip: 'anim_r_restpose', loop: true, onClipEnd: () => undefined }),
};

/** in place of lib/rig/moulds: an empty mesh by the name of the thing, and of the steel it is made of if that is not its own */
export const moulds = {
  loadMould: async ({ mould, steel }: { mould: string; steel?: string }) => (
    Object.assign(new THREE.Mesh(), { name: steel ? `${steel} ${mould}` : mould })
  ),
  preloadMoulds() {},
};

const engines = new Map<string, THREE.Object3D>();
/** the stand-in for the model of a siege engine (engines.ts): the same one for whoever asks */
function engineAt(url: string, height?: PieceHeight): THREE.Object3D {
  const key = `${url} ${height}`;
  if (!engines.has(key)) engines.set(key, Object.assign(engineModel(modelName(url), height), { name: url }));
  return engines.get(key)!;
}

/** in place of world/PropModel: an empty object by the model's file, placed and turned as the model is; a siege engine
 *  has all that moves on it */
export const props = {
  default: ({ url, position = [0, 0, 0], yaw = 0 }: { url: string; position?: [number, number, number]; yaw?: number }) => (
    createElement('object3D', { name: url, position, 'rotation-y': yaw })
  ),
  useNormalizedProp: (url: string, height?: PieceHeight): THREE.Object3D => (
    enginePartsOf(modelName(url)) ? engineAt(url, height) : Object.assign(new THREE.Object3D(), { name: url })
  ),
};
