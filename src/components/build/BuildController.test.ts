// The build view's hand: what is shown of the piece in it, and when it sets that down. (What is drawn is BuildGhost's.)
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import * as THREE from 'three';

vi.mock('@/lib/audio', () => ({ audio: { play() {}, playAt() {}, setLoop() {}, panOf: () => 0 } }));
vi.mock('@react-three/drei', () => ({ OrthographicCamera: ({ ref }: { ref: unknown }) => h('orthographicCamera', { ref } as object) }));
/** what is to be drawn now */
let shown: BuildGhostProps;
vi.mock('./BuildGhost', () => ({ default: (props: BuildGhostProps) => { shown = props; return null; } }));

import { sizeFor } from '@/game/data/buildables';
import { useGameStore } from '@/game/store/gameStore';
import { layHomeGround } from '@/game/ground';
import { playerState } from '@/game/playerState';
import { slope } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import { buildActs } from '@/game/buildActs';
import BuildController from './BuildController';
import { fingers } from './useBuildCamera';
import type { BuildGhostProps } from './BuildGhost';

/** the browser's window, as far as the build view looks at it: who listens to what */
const ears = new Map<string, Set<(e: unknown) => void>>();
const browser = {
  addEventListener: (type: string, hear: (e: unknown) => void) => void (ears.get(type) ?? ears.set(type, new Set()).get(type)!).add(hear),
  removeEventListener: (type: string, hear: (e: unknown) => void) => void ears.get(type)?.delete(hear),
};
beforeAll(() => { vi.stubGlobal('window', browser); });
afterAll(() => { vi.unstubAllGlobals(); });

const game = useGameStore.getState;
let mounted: Mounted;
beforeEach(() => {
  useGameStore.setState({
    buildings: [], nodes: [], paused: false, destination: null, keep: null, landTier: 1, unlocks: ['building2', 'mining'],
    inventory: { ...game().inventory, wood: 90, plank: 90, stone: 90, iron_bar: 90 }, notify: () => {},
    buildMode: true, buildSelection: null, blueprintSelection: null, movingBuilding: null, buildTool: 'build', freeformBuild: false,
  });
});
afterEach(async () => { await mounted.unmount(); });

/** opens the build view with this piece in hand */
async function hold(type: string) {
  useGameStore.setState({ buildSelection: type });
  mounted = await mountScene(h(BuildController));
}
type Hears = { __r3f?: { handlers: Partial<Record<string, (e: object) => void>> } };
/** the mouse does this over a spot on the ground */
async function mouse(does: 'onPointerMove' | 'onPointerDown' | 'onPointerUp', x: number, z: number, more: object = {}) {
  let ground: Hears | undefined;
  mounted.scene.traverse((thing: THREE.Object3D) => { if ((thing as Hears).__r3f?.handlers.onPointerMove) ground = thing as Hears; });
  await mounted.change(() => ground!.__r3f!.handlers[does]!({ point: { x, y: 0, z }, button: 0, stopPropagation() {}, ...more }));
}
const press = (code: string) => mounted.change(() => ears.get('keydown')!.forEach((hear) => hear({ code })));
/** the spots of the pieces that are shown, and whether each may stand there */
const seen = () => shown.laying.map(({ x, z, ok }) => [x, z, ok]);
/** it takes thirteen of these to set something down (0.4 seconds) */
const FRAME = 1 / 32;
const standing = () => game().buildings.map(({ type, x, z }) => [type, x, z]);

describe('a piece in hand', () => {
  it('is set down once the button has been held over its spot for long enough', async () => {
    await hold('campfire');
    await mouse('onPointerMove', 5, -4.9);
    expect([seen(), shown.held?.type, shown.rising]).toEqual([[[5, -5, true]], 'campfire', 0]);
    await mouse('onPointerDown', 5, -4.9);
    await mounted.frames(12, FRAME);
    expect([standing(), shown.rising]).toEqual([[], expect.closeTo(0.9375, 9)]);
    await mounted.frames(1, FRAME);
    expect([standing(), shown.rising]).toEqual([[['campfire', 5, -5]], 0]);
  });

  it('is not, if it is taken to another spot meanwhile: that one has to be waited for from the beginning', async () => {
    await hold('campfire');
    await mouse('onPointerMove', 5, -5);
    await mouse('onPointerDown', 5, -5);
    await mounted.frames(11, FRAME);
    await mouse('onPointerMove', 9, -5);
    await mounted.frames(12, FRAME);
    expect(standing()).toEqual([]);
    await mounted.frames(1, FRAME);
    expect(standing()).toEqual([['campfire', 9, -5]]);
  });
});

describe('a spot where something has just been set down', () => {
  beforeEach(async () => {
    await hold('campfire');
    await mouse('onPointerMove', 5, -5);
    await mouse('onPointerDown', 5, -5);
    await mounted.frames(13, FRAME);
    await mouse('onPointerUp', 5, -5);
    expect(standing()).toHaveLength(1);
  });

  it('shows nothing of the next piece, which cannot stand there, until the cursor has been somewhere else', async () => {
    expect([seen(), shown.held]).toEqual([[], null]);
    await mouse('onPointerMove', 5.3, -4.8); // (on the same square)
    expect([seen(), shown.held]).toEqual([[], null]);
    await mouse('onPointerMove', 7, -5);
    expect(seen()).toEqual([[7, -5, true]]);
    await mouse('onPointerMove', 5, -5);
    expect(seen()).toEqual([[5, -5, false]]);
  });

  it('shows it at once when that is turned, or something else is taken in hand', async () => {
    await press('KeyR');
    expect(seen()).toEqual([[5, -5, false]]);
    await mouse('onPointerMove', 9, -5);
    await mouse('onPointerDown', 9, -5);
    await mounted.frames(13, FRAME);
    expect([seen(), standing().length]).toEqual([[], 2]);
    await mounted.change(() => useGameStore.setState({ buildSelection: 'bed' }));
    expect(seen()).toEqual([[9, -5, false]]);
  });

  it('shows it again as soon as it may stand there: if what was set down is taken back', async () => {
    await press('KeyU');
    expect([standing(), seen()]).toEqual([[], [[5, -5, true]]]);
  });
});

it('shows nothing where a run of walls begins that has just been laid', async () => {
  const [long, deep] = sizeFor('stonewall', 0);
  await hold('stonewall');
  await mouse('onPointerMove', long / 2, deep / 2);
  await mouse('onPointerDown', long / 2, deep / 2, { shiftKey: true });
  await mouse('onPointerMove', long * 1.6, deep / 2);
  expect(seen()).toEqual([[long / 2, deep / 2, true], [long * 1.5, deep / 2, true]]);
  await mouse('onPointerUp', long * 1.6, deep / 2);
  expect(standing()).toHaveLength(2);
  expect([seen(), shown.held]).toEqual([[], null]);
  await mouse('onPointerMove', long / 2, deep / 2 + 6);
  expect(seen()).toHaveLength(1);
});

it('is seen from the same angle over a hill as beside it, with the ground under the middle of the view', async () => {
  // level land, and to the west of it land that is ten meters higher
  layHomeGround(new THREE.Group().add(slope(-60, 0, -60, 60, 10)));
  const at = playerState.x;
  const view = async (x: number) => {
    playerState.x = x;
    await hold('campfire');
    await mounted.frames(3, FRAME);
    let camera!: THREE.Camera;
    mounted.scene.traverse((thing) => { if ((thing as THREE.OrthographicCamera).isOrthographicCamera) camera = thing as THREE.Camera; });
    const looks = camera.getWorldDirection(new THREE.Vector3()), down = Math.asin(-looks.y), { y } = camera.position;
    await mounted.unmount();
    return [y, down * 180 / Math.PI];
  };
  const [[low, there], [high, here]] = [await view(12), await view(-12)];
  playerState.x = at;
  layHomeGround(null);
  expect([high - low, there, here]).toEqual([expect.closeTo(10, 6), expect.closeTo(52, 6), expect.closeTo(52, 6)]);
  mounted = await mountScene(null);
});

describe('a finger', () => {
  const finger = (does: 'onPointerMove' | 'onPointerDown' | 'onPointerUp', x: number, z: number) => mouse(does, x, z, { pointerType: 'touch' });
  const place = () => mounted.change(() => buildActs.now!.place());

  it('lays a piece where it comes down, and a button puts it there', async () => {
    await hold('campfire');
    await finger('onPointerDown', 5, -4.9);
    await finger('onPointerUp', 5, -4.9);
    await mounted.frames(20, FRAME);
    expect([seen(), standing(), buildActs.ready]).toEqual([[[5, -5, true]], [], { many: 1, can: true }]);
    await place();
    expect(standing()).toEqual([['campfire', 5, -5]]);
  });

  it('lays a row of walls as it is drawn along, all of which are put down at one time', async () => {
    await hold('stonewall');
    await finger('onPointerDown', -10, -10);
    await finger('onPointerMove', 10, -10);
    await finger('onPointerUp', 10, -10);
    const many = seen().length;
    expect([many > 1, buildActs.ready]).toEqual([true, { many, can: true }]);
    await place();
    expect(standing()).toHaveLength(many);
    expect(new Set(standing().map(([, , z]) => z)).size).toBe(1);
  });

  it('lays nothing once a second one has come down: they move the view', async () => {
    await hold('stonewall');
    await finger('onPointerDown', -10, -10);
    await finger('onPointerMove', 10, -10);
    fingers.many = true;
    await finger('onPointerMove', 12, -10);
    fingers.many = false;
    expect(seen()).toHaveLength(1);
  });
});
