import { afterEach, describe, expect, it } from 'vitest';
import { useEnemyStore } from '@/game/combat';
import { dragonAir, dragonAirBlack } from '@/game/dragonAir';
import type { Agent } from '../core/Agent';
import { FLEE_TO_SAFETY } from './flee';

/** whether somebody of the homestead runs, and whether a settler does */
const runs = () => [null, 'template-08'].map((region) => FLEE_TO_SAFETY.considerations[0].input({ region } as Agent, { target: null, now: 0 }) === 1);

afterEach(() => {
  useEnemyStore.getState().clear();
  dragonAir.hostile = dragonAirBlack.hostile = false;
});

describe('running from a raid', () => {
  it("is for the homestead's folk: raiders and dragons come for the homestead alone", () => {
    expect(runs()).toEqual([false, false]);
    useEnemyStore.getState().spawn('bandit', 30, 30, true);
    expect(runs()).toEqual([true, false]);
    useEnemyStore.getState().clear();
    for (const dragon of [dragonAir, dragonAirBlack]) {
      dragon.hostile = true;
      expect(runs()).toEqual([true, false]);
      dragon.hostile = false;
    }
  });

  it('is not for a foe who came by himself', () => {
    useEnemyStore.getState().spawn('skeleton', 30, 30);
    expect(runs()).toEqual([false, false]);
  });
});
