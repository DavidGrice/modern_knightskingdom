// The great hall as one walks into it: which stones of its floor fall into place in front of one, and what shines.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('./Shine', () => ({ default: ({ light, position, share }: { light: Light; position: [number, number, number]; share: () => number }) => (
  createElement('object3D', { name: 'shine', position, userData: { light, share } })
) }));

import { stonesOf } from '@/game/brickwork/hall';
import { GEM_LIGHTS, PANE_LIGHTS } from '@/game/data/lights';
import type { FloorId } from '@/game/mosaic/floors';
import { levelsOf } from '@/game/mosaic/mosaic';
import { useGameStore } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import type { SkillId } from '@/game/types';
import { HallStone } from '@/lib/hallStone';
import type { Light } from '@/lib/shining';
import { mountScene, type Mounted } from '@/testing/scene';
import GreatHall from './GreatHall';

const XP: Record<SkillId, number> = { woodcutting: 400, building: 0, combat: 900, farming: 0, mining: 400, smithing: 0, fishing: 0 };
const before = useGameStore.getState();
let mounted: Mounted | null = null, calm = false;
const enter = async () => { mounted = await mountScene(createElement(GreatHall)); };
const leave = async () => { await mounted?.unmount(); mounted = null; };
beforeEach(() => { calm = false; vi.stubGlobal('window', { matchMedia: () => ({ matches: calm }) }); });
afterEach(async () => { await leave(); useGameStore.setState(before, true); vi.unstubAllGlobals(); });

const know = (xp: Record<SkillId, number>, floor: FloorId = 'star') => useGameStore.setState((s) => ({ xp, mosaic: { ...s.mosaic, floor } }));
const laidAt = (xp: Record<SkillId, number>, floor: FloorId = 'star') => stonesOf(floor, levelsOf(xp)).laid.length;
/** how many stones have lain there, and how many come down */
function stones() {
  const count = { lying: 0, coming: 0, bare: 0 };
  mounted!.scene.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh) || !(o.material instanceof HallStone)) return;
    count[o.material.bare ? 'bare' : o.material.since.value > 1e3 ? 'lying' : 'coming'] += o.count;
  });
  return count;
}
/** the clock of those that come down */
const since = () => { let at = NaN; mounted!.scene.traverse((o) => { if (o instanceof THREE.InstancedMesh && o.material instanceof HallStone && !o.material.bare && o.material.since.value < 1e3) at = o.material.since.value; }); return at; };

it('lets fall what one has not seen lie there yet: all of it at first, then what is new, and on another floor all again', async () => {
  const all = laidAt(XP), more = { ...XP, fishing: 900 };
  expect(all).toBeGreaterThan(100);
  know(XP);
  await enter();
  expect(stones()).toMatchObject({ lying: 0, coming: all });
  // they wait a moment, and then the clock goes on for them, but not while the game is paused
  expect(since()).toBeLessThan(0);
  await mounted!.frames(60, 1 / 20);
  expect(since()).toBeGreaterThan(2);
  const then = since();
  await mounted!.change(() => useGameStore.setState({ paused: true }));
  await mounted!.frames(10);
  expect(since()).toBe(then);
  await mounted!.change(() => useGameStore.setState({ paused: false }));

  // what is learned without a new level brings nothing down again
  await mounted!.change(() => know({ ...XP, combat: XP.combat + 1 }));
  expect(since()).toBe(then);
  await leave();
  await enter();
  expect(stones()).toMatchObject({ lying: all, coming: 0 });

  // ...and a level that one gets while one stands there brings its own stones, and no others
  await mounted!.change(() => know(more));
  expect(stones()).toMatchObject({ lying: all, coming: laidAt(more) - all });
  expect(since()).toBeLessThan(0);
  await leave();
  know(more, 'rose');
  await enter();
  expect(stones()).toMatchObject({ lying: 0, coming: laidAt(more, 'rose') });
});

it('lets the first visit of another knight be a first one, and none fall unseen behind an open window', async () => {
  know(XP, 'rose');
  await enter();
  await leave();
  runSessionResetHooks();
  await enter();
  expect(stones()).toMatchObject({ lying: 0, coming: laidAt(XP, 'rose') });
  // another floor is chosen in the window: it comes down once that is closed
  await mounted!.change(() => { know(XP, 'star'); useGameStore.setState({ panel: 'skills' }); });
  await mounted!.frames(60, 1 / 20);
  expect(since()).toBeLessThan(0);
  await mounted!.change(() => useGameStore.setState({ panel: 'none' }));
  await mounted!.frames(20, 1 / 20);
  const begun = since();
  expect(begun).toBeGreaterThan(0);
  // (what falls already goes on, whatever is opened)
  await mounted!.change(() => useGameStore.setState({ panel: 'skills' }));
  await mounted!.frames(20, 1 / 20);
  expect(since()).toBeGreaterThan(begun + 0.5);
});

it('has them lie there at once for whoever asked for less movement', async () => {
  calm = true;
  know(XP, 'wheel');
  await enter();
  expect(stones()).toMatchObject({ lying: laidAt(XP, 'wheel'), coming: 0 });
  expect(stones().bare).toBe(stonesOf('wheel', levelsOf(XP)).bare.length);
});

it('shines by every window as much as that is filled, and by the gems of a skill once one is open', async () => {
  know({ ...XP, combat: 1e6 });
  await enter();
  const lights: { light: Light; share: () => number }[] = [];
  mounted!.scene.traverse((o) => { if (o.name === 'shine') lights.push(o.userData as { light: Light; share: () => number }); });
  const share = (light: Light) => lights.filter((it) => it.light === light).map((it) => it.share());
  expect(share(PANE_LIGHTS.combat)).toEqual([1]);
  expect(share(PANE_LIGHTS.fishing)[0]).toBeLessThan(0.3);
  expect(share(PANE_LIGHTS.mining)[0]).toBeLessThan(share(PANE_LIGHTS.combat)[0]);
  expect(share(GEM_LIGHTS.combat)).toEqual([1]);
  expect(share(GEM_LIGHTS.fishing)).toEqual([]);
  expect(lights.filter(({ light }) => Object.values(PANE_LIGHTS).includes(light))).toHaveLength(7);
});
