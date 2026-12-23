import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { useEnemyStore, type EnemyData } from '@/game/combat';
import { stepEnemy } from './enemyAi/step';
import { speedOf } from './enemyAi/movement';
import { playerState } from './playerState';
import { useGameStore } from './store/gameStore';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';

// F-19's golden: an enemy at a destination with no claimed flag to make for (a camp's guard, a band's sentry), written
// and run on main before the plot raiders were given theirs. He sees the player at 26 m and no further, comes at him,
// and otherwise wanders where he is.

const G = 'challenge-3';
const at = WORLD_DESTINATION_BY_ID[G].origin;

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  useGameStore.setState({ destination: G, buildings: [], buildMode: false, paused: false });
  useEnemyStore.setState({ enemies: [] });
});
const wasPlayer = { ...playerState };
afterEach(() => { vi.restoreAllMocks(); Object.assign(playerState, wasPlayer); useEnemyStore.setState({ enemies: [] }); useGameStore.setState({ destination: null }); });

const frame = (e: EnemyData) => ({
  data: e, group: { current: new THREE.Group() }, rigRef: { current: null }, scatter: { current: null },
  path: { current: { pts: [], i: 0, t: 0, tx: 0, tz: 0 } }, clip: '', setClip: () => {}, cue: { n: 0, held: false }, setCue: () => {},
  pace: { current: { x: e.mob.x, z: e.mob.z, v: 0 } }, setRidePace: () => {}, remove: () => {},
  enemyAtHome: false, speed: speedOf(e),
});

describe('golden: an enemy at a destination with no flag to make for', () => {
  it('wanders with the player 27 m off, and comes at him from 25 m', () => {
    for (const [off, state] of [[27, 'wander'], [25, 'chase']] as const) {
      useEnemyStore.setState({ enemies: [] });
      useEnemyStore.getState().spawn('skeleton', at.x, at.z, false, undefined, false, false, 1, false, G);
      const e = useEnemyStore.getState().enemies[0];
      Object.assign(playerState, { x: at.x + off, z: at.z, y: 0 });
      stepEnemy(frame(e) as never, 0.05);
      expect([off, e.mob.state]).toEqual([off, state]);
    }
  });
});
