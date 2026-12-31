// What a chapel does: its bell, how glad people are of it, and a night of watching in it.
import { afterEach, describe, expect, it } from 'vitest';

import { bellRings, VIGIL } from './chapel';
import { combatState } from './combat/state';
import { damagePlayer } from './combat/playerDamage';
import { contentmentOf } from './contentment';
import { rollDay } from './dayRollover';
import { worldEnv } from './env';
import { useGameStore } from './store/gameStore';
import type { PlacedBuilding, Villager } from './types';

const CHAPEL: PlacedBuilding = { id: 'c1', type: 'chapel', x: 0, z: 0, rot: 0, built: 1 };
const ADA = { id: 'g1', name: 'Ada', job: 'farmer' } as Villager, WAT = { id: 'g2', name: 'Wat', job: 'defender' } as Villager;
const st = () => useGameStore.getState();
const { time, dayCount } = worldEnv;
afterEach(() => { useGameStore.setState({ buildings: [], landmarks: {} }); Object.assign(worldEnv, { time, dayCount }); });

it('rings as the clock comes to the end of the work, once, and not for whoever sleeps past it', () => {
  const at = (hours: number) => hours / 24;
  expect([[19.9, 20.01], [20.01, 20.1], [12, 12.1], [23.99, 0.01], [19, 6.5], [6.5, 21]].map(([a, b]) => bellRings(at(a), at(b)))).toEqual([true, false, false, false, false, false]);
});

describe('its bell', () => {
  const live = (who: Villager, ...buildings: PlacedBuilding[]) => contentmentOf(who, { villagers: [ADA, WAT], buildings, chronicle: [] })!;

  it('makes everybody a little more content who lives where it is heard, the guards too', () => {
    for (const who of [ADA, WAT]) {
      const [without, near] = [live(who), live(who, CHAPEL)];
      expect(near.has).toEqual([...without.has, 'the evening bell']);
      expect(near.saves - without.saves).toBeCloseTo(who === WAT ? 0.02 : 0.01, 9);
      expect(live(who, { ...CHAPEL, world: 'template-04' }).has).toEqual(without.has);
    }
  });

  it('is missed by nobody who has no chapel', () => {
    for (const who of [ADA, WAT]) expect(live(who).lacks.join()).not.toContain('bell');
  });
});

describe('a night of watching in it', () => {
  const harm = () => { Object.assign(combatState, { hp: 100, blocking: false, iframeUntil: 0 }); damagePlayer(20); return 100 - combatState.hp; };

  it('goes on to the dawn as sleep does, and has blows do less harm until the day is over', () => {
    Object.assign(worldEnv, { time: 22 / 24, dayCount: 7 });
    const usual = harm();
    st().keepVigil();
    expect([worldEnv.dayCount, st().dayCount, st().landmarks.vigil]).toEqual([8, 8, 8]);
    expect(harm()).toBeCloseTo(usual * VIGIL, 6);
    rollDay();
    expect(harm()).toBeCloseTo(usual, 6);
  });
});
