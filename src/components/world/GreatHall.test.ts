// The great hall as one walks into it: which stones of its floor fall into place in front of one, and what shines.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('./Shine', () => ({ default: ({ light, position, share }: { light: Light; position: [number, number, number]; share: () => number }) => (
  createElement('object3D', { name: 'shine', position, userData: { light, share } })
) }));

import { STUD } from '@/game/brickwork/floors';
import { HALF, stonesOf } from '@/game/brickwork/hall';
import { HUNG, type HungId } from '@/game/brickwork/hallWalls';
import { GEM_LIGHTS, LIGHTS, PANE_LIGHTS } from '@/game/data/lights';
import type { FloorId } from '@/game/mosaic/floors';
import { FRESH_MOSAIC, levelsOf, type Mosaic } from '@/game/mosaic/mosaic';
import { PICTURES, PICTURE_STONES, placesFor, pouredFrom, type PictureId } from '@/game/mosaic/pictures';
import { useGameStore } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import type { SkillId } from '@/game/types';
import { audio } from '@/lib/audio';
import { HallStone } from '@/lib/hallStone';
import type { Light } from '@/lib/shining';
import { mountScene, type Mounted } from '@/testing/scene';
import GreatHall from './GreatHall';

const XP: Record<SkillId, number> = { woodcutting: 400, building: 0, combat: 900, farming: 0, mining: 400, smithing: 0, fishing: 0 };
const before = useGameStore.getState();
let mounted: Mounted | null = null, calm = false;
const enter = async () => { mounted = await mountScene(createElement(GreatHall)); };
const leave = async () => { await mounted?.unmount(); mounted = null; };
beforeEach(() => { calm = false; vi.spyOn(audio, 'play').mockImplementation(() => null); vi.stubGlobal('window', { matchMedia: () => ({ matches: calm }) }); });
afterEach(async () => { await leave(); useGameStore.setState(before, true); runSessionResetHooks(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const know = (xp: Record<SkillId, number>, floor: FloorId = 'star') => useGameStore.setState((s) => ({ xp, mosaic: { ...s.mosaic, floor } }));
const laidAt = (xp: Record<SkillId, number>, floor: FloorId = 'star') => stonesOf(floor, levelsOf(xp)).laid.length;
/** the batches of stones on the floor, or of what hangs at a place of the walls (but for the banners, whose stones lie from the first) */
function batches(on: HungId | 'floor' = 'floor') {
  const all: THREE.InstancedMesh<THREE.BufferGeometry, HallStone>[] = [], at = new THREE.Vector3();
  mounted!.scene.updateMatrixWorld(true);
  mounted!.scene.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh) || !(o.material instanceof HallStone) || (on === 'floor') !== !!o.material.about) return;
    if (on === 'floor' || at.setFromMatrixPosition(o.matrixWorld).distanceTo(new THREE.Vector3(...HUNG[on].at)) < 1e-6) all.push(o);
  });
  return all;
}
/** how many stones have lain there, and how many come down */
function stones(on?: HungId) {
  const count = { lying: 0, coming: 0, bare: 0 };
  for (const { material, count: many } of batches(on)) count[material.bare ? 'bare' : material.since.value > 1e3 ? 'lying' : 'coming'] += many;
  return count;
}
/** the clock of those that come down */
const since = (on?: HungId) => batches(on).find(({ material }) => !material.bare && material.since.value < 1e3)?.material.since.value ?? NaN;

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

describe('what hangs on the walls', () => {
  const parts = (id: PictureId, ...skills: SkillId[]) => pouredFrom(new Set(skills.flatMap((skill) => placesFor(PICTURES[id], skill))));
  const many = (id: PictureId, ...skills: SkillId[]) => skills.reduce((sum, skill) => sum + placesFor(PICTURES[id], skill).length, 0);
  const hang = (mosaic: Partial<Mosaic>) => useGameStore.setState({ xp: XP, mosaic: { ...FRESH_MOSAIC, ...mosaic } });

  it('are the pictures one has, with the stones that are poured, and the shield one wears', async () => {
    hang({ made: ['bull'], poured: { lion: parts('lion', 'farming'), bull: parts('bull', 'combat', 'mining') }, laid: { knight: { 'combat.1': [0, 0, 0] } } });
    await enter();
    const [face, field] = [many('lion', 'farming'), many('bull', 'combat', 'mining')];
    expect(stones('lion')).toEqual({ lying: 0, coming: face, bare: PICTURE_STONES - face });
    expect(stones('bull')).toEqual({ lying: 0, coming: field, bare: PICTURE_STONES - field });
    expect(stones('keep')).toEqual({ lying: 0, coming: 0, bare: PICTURE_STONES });
    expect([batches('dragon'), batches('salmon')]).toEqual([[], []]);
    const shield = stones('shield');
    expect(shield.coming).toBeGreaterThan(0);
    expect(shield.coming + shield.bare).toBe(9 * 7 + 7 + 5 + 3);
    // it is seen by a light of its own, the brighter the more of it lies
    const lights: { light: Light; share: () => number }[] = [];
    mounted!.scene.traverse((o) => { if (o.name === 'shine') lights.push(o.userData as { light: Light; share: () => number }); });
    const shares = lights.filter(({ light }) => light === LIGHTS.picture).map(({ share }) => share());
    expect(shares).toHaveLength(4);
    expect(Math.min(...shares)).toBeGreaterThan(0.3);
    expect(new Set(shares).size).toBeGreaterThan(2);
  });

  it('hang flat on their walls, the right way up, and look into the hall', async () => {
    hang({ made: ['dragon', 'bull', 'salmon'] });
    await enter();
    const at = new THREE.Vector3(), row = new THREE.Matrix4(), WALL = HALF.z * STUD;
    /** where the stone of a place is in the hall, and which way its top looks */
    const stoneAt = (id: PictureId, place: number) => {
      const [bed] = batches(id).filter(({ material }) => material.bare);
      bed.getMatrixAt(place, row);
      return { ...at.setFromMatrixPosition(row).applyMatrix4(bed.matrixWorld), top: new THREE.Vector3(0, 1, 0).transformDirection(bed.matrixWorld).toArray().map((way) => Math.round(way) + 0) };
    };
    // (none is poured, so the beds are in the order of the places: the first is the upper left one, the last the lower right)
    for (const [id, wall, left] of [['lion', 1, 1], ['keep', 1, 1], ['bull', -1, -1], ['salmon', -1, -1]] as const) {
      const [first, last] = [stoneAt(id, 0), stoneAt(id, PICTURE_STONES - 1)];
      for (const { z, top } of [first, last]) { expect(Math.abs(z - wall * WALL)).toBeLessThan(0.3); expect(top).toEqual([0, 0, -wall]); }
      expect(first.y - last.y).toBeCloseTo(19 * STUD, 6);
      expect((first.x - last.x) * left).toBeCloseTo(19 * STUD, 6);
    }
    const [first, last] = [stoneAt('dragon', 0), stoneAt('dragon', PICTURE_STONES - 1)];
    expect(first.top).toEqual([0, -1, 0]);
    expect([first.x - last.x, last.z - first.z]).toEqual([expect.closeTo(19 * STUD, 6), expect.closeTo(19 * STUD, 6)]);
    expect(first.y).toBeCloseTo(last.y, 6);
  });

  it('what is poured in the window comes flying once that is closed, all of it together, and nothing else does', async () => {
    hang({ poured: { keep: parts('keep', 'fishing'), lion: parts('lion', 'farming') } });
    await enter();
    await mounted!.frames(80, 1 / 20);
    const floor = since(), keep = since('keep');
    await mounted!.change(() => useGameStore.setState({ panel: 'skills' }));
    await mounted!.change(() => hang({ poured: { keep: parts('keep', 'fishing'), lion: parts('lion', 'farming', 'smithing') } }));
    await mounted!.frames(20, 1 / 20);
    await mounted!.change(() => hang({ poured: { keep: parts('keep', 'fishing'), lion: parts('lion', 'farming', 'smithing', 'combat') } }));
    await mounted!.frames(20, 1 / 20);
    expect(stones('lion')).toMatchObject({ lying: many('lion', 'farming'), coming: many('lion', 'smithing', 'combat') });
    expect(since('lion')).toBeLessThan(0);
    // (the floor and the other pictures lie as they lay: their clocks go on)
    expect([since() > floor, since('keep') > keep]).toEqual([true, true]);
    await mounted!.change(() => useGameStore.setState({ panel: 'none' }));
    await mounted!.frames(30, 1 / 20);
    expect(since('lion')).toBeGreaterThan(0.5);
    // the next pour finds all of these there
    await mounted!.change(() => hang({ poured: { keep: parts('keep', 'fishing'), lion: parts('lion', 'farming', 'smithing', 'combat', 'fishing') } }));
    expect(stones('lion')).toMatchObject({ lying: many('lion', 'farming', 'smithing', 'combat'), coming: many('lion', 'fishing') });
  });

  it('another shield is laid anew, and a plate that is moved flies to its new place', async () => {
    hang({ laid: { knight: { 'mining.1': [0, 0, 0], 'combat.1': [0, 3, 0] } } });
    await enter();
    await mounted!.frames(30, 1 / 20);
    const all = stones('shield').coming;
    await mounted!.change(() => hang({ laid: { knight: { 'mining.1': [4, 0, 0], 'combat.1': [0, 3, 0] } } }));
    const { lying, coming } = stones('shield');
    expect([lying > 0, coming > 0, lying + coming]).toEqual([true, true, all]);
    await mounted!.frames(30, 1 / 20);
    await mounted!.change(() => hang({ shield: 'kite', made: ['kite'], laid: { kite: { 'mining.1': [2, 2, 0] } } }));
    expect(stones('shield')).toMatchObject({ lying: 0 });
    expect(stones('shield').coming).toBeGreaterThan(0);
  });

  it('lie there at once for whoever asked for less movement, and without a sound', async () => {
    calm = true;
    hang({ poured: { lion: parts('lion', 'farming') } });
    await enter();
    await mounted!.frames(40, 1 / 20);
    expect(stones('lion')).toMatchObject({ lying: many('lion', 'farming'), coming: 0 });
    expect(audio.play).not.toHaveBeenCalled();
  });

  it('are heard as they land, but never as a rattle', async () => {
    let now = 1e6;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    hang({ poured: { lion: parts('lion', 'farming'), keep: parts('keep', 'fishing') } });
    await enter();
    for (let i = 0; i < 100; i++) { now += 50; await mounted!.frames(1, 1 / 20); }
    const clicks = vi.mocked(audio.play).mock.calls.filter(([name]) => name === 'brick_link').length;
    expect(clicks).toBeGreaterThan(5);
    expect(clicks).toBeLessThan(30);
    // ...and a few stones no more often than there are of them
    vi.mocked(audio.play).mockClear();
    const [one, two] = placesFor(PICTURES.lion, 'smithing');
    await mounted!.change(() => hang({ poured: { lion: pouredFrom(new Set([...placesFor(PICTURES.lion, 'farming'), one, two])), keep: parts('keep', 'fishing') } }));
    expect(stones('lion').coming).toBe(2);
    for (let i = 0; i < 100; i++) { now += 50; await mounted!.frames(1, 1 / 20); }
    expect(vi.mocked(audio.play).mock.calls.length).toBeGreaterThan(0);
    expect(vi.mocked(audio.play).mock.calls.length).toBeLessThan(3);
  });
});
