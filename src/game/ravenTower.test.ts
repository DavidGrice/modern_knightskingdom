// What the ravens' tower at home does for the settlements: word a day before an attack, and riders for one that is surrounded.
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { ravenWords } from './data/ravens';
import { rollDay } from './dayRollover';
import { difficultyState } from './difficulty';
import { worldEnv } from './env';
import { attackerOn, newDay } from './garrisonDays';
import { isFree } from './garrisons';
import { findTarget } from './interaction/findTarget';
import { performAction } from './interaction/performAction';
import { HELP_COSTS, helpFor, RESTS_FOR } from './ravenTower';
import { useGameStore } from './store/gameStore';
import type { PlacedBuilding, Settlement } from './types';

const RUINS = 'template-08', PASS = 'template-07', THREAT = { tier: 0, difficultyMult: 1 };
const TOWER: PlacedBuilding = { id: 'r1', type: 'raven_tower', x: 60, z: 60, rot: 0, built: 1 };
const settled = (more: Partial<Settlement> = {}): Settlement => ({ since: 0, lastCollectedAt: 1000, raidedOn: 0, ...more });
const siege = (day: number) => settled({ siege: { day, at: 5000, house: null, band: null } });
const nextAttack = (from: number) => { for (let day = from; ; day++) if (attackerOn(game(), RUINS, day)) return day; };

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [TOWER], villagers: [], chronicle: [], allegiance: 100, inventory: { gold: 50 }, settlements: { [RUINS]: settled() } });
  Object.assign(worldEnv, { time: 0.5, dayCount: 9 });
  Object.assign(difficultyState, THREAT);
  return () => { vi.restoreAllMocks(); Object.assign(worldEnv, { time: 0.5, dayCount: 0 }); };
});

describe('word of an attack', () => {
  it('comes the day before, with a tower at home, and the attack comes as it said', () => {
    const day = nextAttack(6), before = newDay(game(), day - 1, 0, THREAT);
    expect(before!.ravens).toEqual([{ kind: 'coming', world: RUINS, name: expect.any(String) }]);
    expect(before!.settlements).toEqual(game().settlements);
    expect(newDay(game(), day, 0, THREAT)!.ravens).toMatchObject([{ kind: 'besieged', world: RUINS }]);
  });

  it('comes from no other tower, and not without one', () => {
    const day = nextAttack(6);
    for (const buildings of [[], [{ ...TOWER, built: 0.5 }], [{ ...TOWER, world: RUINS }]]) {
      useGameStore.setState({ buildings });
      expect(newDay(game(), day - 1, 0, THREAT)).toBeNull();
    }
  });

  it('can be read', () => {
    for (const kind of ['coming', 'relieved'] as const) expect(ravenWords({ kind, day: 0, world: RUINS, name: 'the Reed Wolves' })).toMatch(/Reed Wolves.*Old Ruins|Old Ruins.*Reed Wolves/);
  });
});

describe('help', () => {
  /** what the tower offers to whoever stands before it and looks at it */
  function offered() {
    const camera = new THREE.PerspectiveCamera(), pos = { current: new THREE.Vector3(TOWER.x, 1.6, TOWER.z + 2.6) };
    camera.position.copy(pos.current);
    camera.lookAt(TOWER.x, 1.6, TOWER.z);
    camera.updateMatrixWorld();
    return findTarget({ camera, pos }, game());
  }
  const press = () => performAction({ pos: { current: new THREE.Vector3() }, grounded: { current: true }, talkCooldown: { current: 0 }, vel: { current: new THREE.Vector3() }, yaw: { current: 0 } }, offered()!, game());

  it('is offered while somebody needs it, and else what the ravens have brought', () => {
    expect(offered()).toMatchObject({ kind: 'lore', actionable: true });
    press();
    expect([game().panel, game().lorePage]).toEqual(['chronicle', 'ravens']);
    game().setPanel('none');
    expect(game().lorePage).toBeNull();
    useGameStore.setState({ settlements: { [RUINS]: siege(9) } });
    expect(offered()).toMatchObject({ kind: 'raven_help', actionable: true, label: `Send a raven for help to the Old Ruins (${HELP_COSTS} gold)` });
  });

  it('is there by the next dawn: the raiders are gone, and the settlement goes on paying from where it was', () => {
    useGameStore.setState({ settlements: { [RUINS]: siege(8), [PASS]: siege(9) } });
    press();
    expect(game().inventory.gold).toBe(50 - HELP_COSTS);
    expect(offered()).toMatchObject({ kind: 'raven_help', actionable: false });
    press(); // (nothing goes twice)
    expect(game().inventory.gold).toBe(50 - HELP_COSTS);
    rollDay();
    // (this would have been the day on which it was lost)
    expect(isFree(game().settlements[RUINS])).toBe(true);
    expect(game().settlements[RUINS].lastCollectedAt).toBeGreaterThan(1000);
    expect(game().ravens.map(({ kind, world }) => `${kind} ${world}`)).toEqual([`relieved ${RUINS}`, `lastDay ${PASS}`]);
  });

  it('has to be paid for, and the raven rests between two flights', () => {
    useGameStore.setState({ settlements: { [RUINS]: siege(9) }, inventory: { gold: HELP_COSTS - 1 } });
    expect(helpFor(game(), 9)).toEqual({ world: RUINS, not: expect.stringContaining('gold') });
    game().sendForHelp(RUINS);
    expect(game().landmarks.raven).toBeUndefined();
    useGameStore.setState({ inventory: { gold: 500 }, landmarks: { raven: { day: 9, to: PASS } } });
    expect(Array.from({ length: RESTS_FOR + 1 }, (_, i) => !!helpFor(game(), 9 + i)!.not)).toEqual([...Array(RESTS_FOR).fill(true), false]);
  });
});
