// @vitest-environment happy-dom
// The map while one plays: what the instrument is given to show, and the plate beside it that says where and when one is.
import '@/testing/page';
import { act, render } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as marks from '@/game/atlas/marks';
import { combatState, useEnemyStore } from '@/game/combat';
import { pocketFor } from '@/game/data/interiors';
import { ARENA_ORIGIN } from '@/game/data/worlds';
import { worldEnv } from '@/game/env';
import { playerState, resetPlayerState } from '@/game/playerState';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { PlacedBuilding } from '@/game/types';
import { errorLog } from '@/lib/errorLog';
import { foe } from '@/testing/foes';
import { framesByHand } from '@/testing/frames';
import { begin, game } from '@/testing/session';
import type { RoundView } from './round';
import RoundMap from './RoundMap';

const dial = vi.hoisted(() => ({ label: '', view: (): unknown => null }));
vi.mock('./Dial', () => ({ default: (given: typeof dial) => { Object.assign(dial, given); return h('i'); } }));
const seen = () => dial.view() as RoundView | null;

const { later } = framesByHand(), settings = useAppStore.getState().settings;
const set = (changes: Partial<typeof settings>) => act(() => useAppStore.setState({ settings: { ...useAppStore.getState().settings, ...changes } }));
const show = (rests = false) => { const { rerender } = render(h(RoundMap, { rests })); later(); return (now: boolean) => rerender(h(RoundMap, { rests: now })); };

beforeEach(() => {
  begin({ nodes: [], buildings: [], timeOfDay: 0.5, dayCount: 11 });
  resetPlayerState();
  Object.assign(playerState, { x: 12, z: -30, yaw: 0.7 });
  worldEnv.time = 0.5;
  useAppStore.setState({ settings: { ...settings, mapTurns: true, mapReach: 'near' } });
});
afterEach(() => {
  vi.restoreAllMocks();
  useEnemyStore.getState().clear();
  combatState.teleportTo = null;
  resetPlayerState();
  expect(errorLog).toEqual([]);
});

describe('what the instrument shows', () => {
  it('is the land where the player is, turned the way they look, or with north at the top', () => {
    show();
    expect(seen()).toMatchObject({ x: 12, z: -30, youX: 12, youZ: -30, turn: 0.7, looks: 0, reach: 80 });
    set({ mapTurns: false });
    expect(seen()).toMatchObject({ x: 12, z: -30, turn: 0, looks: -0.7 });
    Object.assign(playerState, { x: 13, yaw: 0.8 }); // (as it is just now, not when it was last looked up)
    expect(seen()).toMatchObject({ x: 13, youX: 13, looks: -0.8 });
  });

  it('is a room and the arena as a whole, on which the player walks about, and every foe in it', () => {
    const look = vi.spyOn(marks, 'marksHere'), { x, z } = ARENA_ORIGIN;
    act(() => useGameStore.setState({ destination: 'arena' }));
    Object.assign(playerState, { x: x + 38, z });
    foe(x - 38, z, 'bandit', 'arena');
    show();
    expect(seen()).toMatchObject({ x, z, youX: x + 38, youZ: z, reach: 48 });
    expect(look).toHaveBeenLastCalledWith(game(), { x, z, reach: 48 });
    expect(seen()!.marks).toEqual([expect.objectContaining({ x: x - 38, as: 'foe' })]);
    playerState.x -= 5;
    expect(seen()).toMatchObject({ x, youX: x + 33 });

    const hut = { id: 'h', type: 'hut', x: 5, z: 5, rot: 0 } as PlacedBuilding, room = pocketFor('hut', 'h');
    act(() => useGameStore.setState({ destination: null, buildings: [hut], interior: 'h' }));
    Object.assign(playerState, { x: room.x + 1, z: room.z - 1 });
    later();
    expect(seen()).toMatchObject({ ...room, youX: room.x + 1, youZ: room.z - 1 });
  });

  it('shows more of it when that is chosen', () => {
    show();
    set({ mapReach: 'far' });
    later();
    expect(seen()!.reach).toBe(200);
  });

  it('has the sun where it stands in the sky, and none under a roof', () => {
    show();
    expect(seen()!.hour).toEqual({ bearing: expect.closeTo(180, 5), night: false });
    act(() => useGameStore.setState({ destination: 'dungeon' }));
    later();
    expect(seen()!.hour).toBeNull();
    act(() => useGameStore.setState({ destination: null, interior: 'hut' }));
    later();
    expect(seen()!.hour).toBeNull();
  });

  it('looks up who is there ten times a second, round where the player is', () => {
    const look = vi.spyOn(marks, 'marksHere');
    show();
    expect(look).toHaveBeenLastCalledWith(game(), { x: 12, z: -30, reach: 80 });
    look.mockClear();
    for (let i = 0; i < 60; i++) later(1000 / 60);
    expect(look.mock.calls.length).toBeGreaterThanOrEqual(8);
    expect(look.mock.calls.length).toBeLessThanOrEqual(10);
  });

  it('is the place they have come to from the very first picture there on, not that which they have left', () => {
    show();
    const home = seen()!.land, { x, z } = ARENA_ORIGIN;
    act(() => useGameStore.setState({ destination: 'arena' }));
    Object.assign(playerState, { x: x + 9, z });
    expect(seen()).toMatchObject({ x, z, youX: x + 9, reach: 48 }); // (long before the next look is due)
    expect(seen()!.land).not.toBe(home);
    const hut = { id: 'h', type: 'hut', x: 5, z: 5, rot: 0 } as PlacedBuilding, room = pocketFor('hut', 'h');
    act(() => useGameStore.setState({ destination: null, buildings: [hut], interior: 'h' }));
    Object.assign(playerState, { x: room.x, z: room.z });
    expect(seen()).toMatchObject({ ...room, hour: null });
    act(() => useGameStore.setState({ interior: null }));
    Object.assign(playerState, { x: 5, z: 9 });
    expect([seen()!.land.beyond, seen()!.x, seen()!.z]).toEqual(['grass', 5, 9]);
  });

  it.each([
    ['set down there', () => { playerState.pendingTeleport = { x: 4200, z: 4200 }; }, () => { playerState.pendingTeleport = null; }],
    ['put back on their feet', () => { combatState.teleportTo = [0, 26]; }, () => { combatState.teleportTo = null; }],
  ])('stays as it is while they are on their way, until they have been %s', (_, leaves, arrives) => {
    show();
    leaves();
    act(() => useGameStore.setState({ destination: 'dungeon' }));
    expect(seen()).toBeNull();
    arrives();
    expect(seen()).toMatchObject({ reach: 36, hour: null });
  });

  it('stays the very same for whoever stands still, so that nothing is painted anew', () => {
    foe(20, -30);
    show();
    const before = seen()!;
    for (let i = 0; i < 20; i++) { worldEnv.time += 0.00004; later(); } // (a fifth of a degree in all)
    const after = seen()!;
    expect(before.marks.length).toBeGreaterThan(0);
    expect((['land', 'marks', 'hour'] as const).map((part) => after[part] === before[part])).toEqual([true, true, true]);
    useEnemyStore.getState().enemies[0].mob.x += 1;
    worldEnv.time += 0.01;
    later();
    expect((['land', 'marks', 'hour'] as const).map((part) => seen()![part] === before[part])).toEqual([true, false, false]);
  });

  it('is nothing before the first look, and while nobody sees it', () => {
    const look = vi.spyOn(marks, 'marksHere');
    const rests = show(true);
    expect([seen(), look.mock.calls.length]).toEqual([null, 0]);
    rests(false);
    expect(seen()).toBeNull();
    later();
    expect(seen()).not.toBeNull();
    look.mockClear();
    rests(true);
    later();
    expect([seen(), look.mock.calls.length]).toEqual([null, 0]);
  });

  it('is named for whoever cannot see it', () => {
    show();
    expect(dial.label).toMatch(/^Map of the land around you/);
  });
});

describe('the plate beside it', () => {
  const plate = () => ['b', 'span'].map((part) => document.querySelector(`.ui-place ${part}`)!.textContent);

  it('says where the player is and what day and hour it is, a long name in two lines', () => {
    show();
    expect(plate()).toEqual(['The\nHomestead', 'Day 12, 12:00']);
    act(() => useGameStore.setState({ destination: 'template-02', timeOfDay: 0.8 }));
    later();
    expect(plate()).toEqual(['The Tourney\nGrounds', 'Day 12, 19:10']);
  });

  it('goes with the player from ground to ground', () => {
    show();
    Object.assign(playerState, { x: 150, z: 35 });
    later();
    expect(plate()[0]).toBe('The Old\nQuarry');
  });
});
