// What the pictures in the great hall give, where each of it acts: without it, and with it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { foe } from '@/testing/foes';
import { goes, piece } from '@/testing/foe';
import { begin, game } from '@/testing/session';
import { shotAt } from '@/testing/siege';
import { useEnemyStore, type EnemyData } from '../combat';
import { resolveEnemyKill } from '../combat/kill';
import { caravanRouteKey } from '../data/caravan';
import { homeRaiders, raidField } from '../directors/raidSettle';
import { resolveRaid } from '../raidResolver';
import { raidDirector } from '../directors/raidDirector';
import { raidActive, raidCooldown, raidForce, raidLost, raidPlan } from '../directors/state';
import { breathe, newDragonfire } from '../dragonfire';
import { GREEN_DRAGON } from '../dragonSiegeConfig';
import { defenderMaxHp, registerDefender, resetDefenders } from '../defenders';
import { batterKeep, blowAtGuard, takeFromStore } from '../enemyAi/blows';
import { breaksAndRuns } from '../enemyAi/movement';
import { worldEnv } from '../env';
import { biteWindowMs } from '../fishing';
import { clearMarks, markOf } from '../markedFoes';
import { markSeen } from '../marking';
import { burst, ramCheck } from '../siege';
import { useGameStore } from '../store/gameStore';
import { registerVillagerMob } from '../villagerMobs';
import { SHELTER, setWorkSignal } from '../workSignal';
import type { PlacedBuilding, Villager } from '../types';
import { gameClock } from '../clock';
import { NO_GIFTS, PICTURE_GIFTS, type Gifts } from './gifts';

let told: string[] = [], roll = 0.999;
beforeEach(() => {
  roll = 0.999;
  vi.spyOn(Math, 'random').mockImplementation(() => roll);
  for (const heard of ['play', 'playVoice', 'playOnDemand', 'playAt'] as const) vi.spyOn(audio, heard).mockImplementation((() => null) as never);
  return () => { vi.restoreAllMocks(); };
});
/** a game with these gifts and no others, and changed so much else */
function given(gifts: Partial<Gifts>, changes: object = {}): void {
  begin({ gifts: { ...NO_GIFTS, ...gifts }, notify: (text) => { told.push(text); }, ...changes });
  told = [];
  useEnemyStore.getState().clear();
  resetDefenders(new Set());
}
/** what comes of something without a gift, and with it */
const withAndWithout = <T,>(gifts: Partial<Gifts>, what: () => T, changes: object = {}): [T, T] => [{}, gifts].map((some) => {
  given(some, changes);
  return what();
}) as [T, T];

const LION = PICTURE_GIFTS.lion, KEEP = PICTURE_GIFTS.keep, DRAGON = PICTURE_GIFTS.dragon, BULL = PICTURE_GIFTS.bull, SALMON = PICTURE_GIFTS.salmon;
const GUARD = { id: 'g1', name: 'Ada', job: 'defender', level: 1, loadout: 'sword_shield', world: null } as Villager;
/** what is left of a building of so much */
const hurtOf = (id: string) => (before => before - (game().buildingHp[id] ?? before))(48);

describe("King Leo's Lion", () => {
  it('has the guards last longer, strike harder and see farther, in a fight that nobody watches too', () => {
    const [plain, all] = withAndWithout({ ...LION.whole, ...LION.parts.combat, ...LION.parts.fishing, ...LION.parts.smithing }, () => {
      const { hp, dmg } = raidField(game(), []).garrison[0].fighter;
      return { hp, dmg };
    }, { villagers: [GUARD] });
    // (a guard who is hurt a tenth less lasts as long as one with a ninth more health)
    expect(all).toEqual({ hp: expect.closeTo((plain.hp + 5) / 0.9), dmg: expect.closeTo((plain.dmg + 1) * 1.1) });
    expect(defenderMaxHp(GUARD, 5)).toBe(defenderMaxHp(GUARD) + 5);
  });

  it('has a blow hurt them less', () => {
    const [plain, less] = withAndWithout(LION.parts.smithing!, () => {
      const guard = Object.assign(registerDefender('g1', 0, 0, 0), { hp: 100, maxHp: 100 });
      blowAtGuard(foe(0, 1), game(), guard, 'g1', false);
      return 100 - guard.hp;
    }, { villagers: [GUARD] });
    expect(plain).toBeGreaterThan(0);
    expect(less).toBeCloseTo(plain * 0.9);
  });

  it('brings more in taxes', () => {
    expect(withAndWithout(LION.parts.building!, () => { game().collectTaxes(); return game().inventory.gold; }, {
      villagers: [GUARD, { ...GUARD, id: 'g2' }], buildings: [piece('k', 'keep', 0, 0)], inventory: {}, lastTaxAt: 0,
    })).toEqual([16, 18]);
    expect(told).toEqual(['You collect 18 gold in taxes!']);
  });
});

describe('the Keep on the Hill', () => {
  const hut = (): PlacedBuilding[] => [piece('h', 'storehouse', 0, 0)];
  it('stands up better to raiders, to their engines and to their ram, but not to one of the player\'s own', () => {
    const blows: (() => void)[] = [
      () => batterKeep(foe(0, 2), game(), { buildingId: 'h' } as never),
      () => burst(shotAt(0, 0, { byPlayer: false, mark: { id: 'h', harm: 20, cause: 'x' } } as never)),
      () => { gameClock.advance(5); ramCheck('theirs', { x: 0, z: 0, yaw: 0, long: 1.2 }); },
    ];
    for (const blow of blows) {
      const [plain, less] = withAndWithout(KEEP.whole, () => { blow(); return hurtOf('h'); }, { buildings: hut(), buildingHp: {} });
      expect(plain).toBeGreaterThan(0);
      expect(less).toBeCloseTo(plain * 0.9);
    }
    const [plain, same] = withAndWithout(KEEP.whole, () => { gameClock.advance(5); ramCheck('mine', { x: 0, z: 0, yaw: 0, long: 1.2 }); return hurtOf('h'); }, {
      buildings: [...hut(), piece('mine', 'oc6096-1', 9, 9)], buildingHp: {},
    });
    expect([plain > 0, same]).toEqual([true, plain]);
    // (nor in a raid that nobody watches: see raidResolver.test.ts for what comes of it)
    expect(withAndWithout(KEEP.whole, () => raidField(game(), []).harm)).toEqual([1, 0.9]);
  });

  it('has a thief run with less, whether anybody watches or not', () => {
    const [plain, less] = withAndWithout(KEEP.parts.smithing!, () => {
      const thief = Object.assign(foe(0, 2), { raid: true, thief: true });
      let n = 0;
      while (!thief.mob.fleeing) { takeFromStore(thief, game()); n++; }
      // (and one whom nobody holds up, in a raid that is settled)
      return [n, resolveRaid({ ...raidField(game(), [Object.assign(foe(0, 2), { raid: true, thief: true })]), stores: { wood: 50 } }).stolen.wood];
    }, { inventory: { wood: 50 } });
    expect([plain, less]).toEqual([[20, 20], [15, 15]]);
  });

  it('has the builders build faster, and the miners bring more', () => {
    const EDDA = { id: 'e', name: 'Edda', job: 'builder' } as Villager;
    const [plain, faster] = withAndWithout(KEEP.parts.building!, () => {
      worldEnv.time = 0.5;
      registerVillagerMob('e', 1, 1);
      game().tickVillagers(1);
      return game().buildings[0].built!;
    }, { villagers: [EDDA], buildings: [piece('w', 'stonewall', 0, 0, { built: 0 })] });
    expect(plain).toBeGreaterThan(0);
    expect(faster / plain).toBeCloseTo(1.1);

    // (those paid by the clock; for those who carry it home, see ai/actions/workActivity.test.ts)
    const both = { ...KEEP.parts.mining, ...SALMON.parts.fishing };
    const paid = (job: Villager['job'], what: 'stone' | 'fish') => withAndWithout(both, () => {
      worldEnv.time = 0.5;
      setWorkSignal('e', { active: true, targetId: null, kind: SHELTER });
      while (!game().inventory[what]) game().tickVillagers(5);
      return game().inventory[what];
    }, { villagers: [{ ...EDDA, job }], inventory: {}, buildings: [] });
    expect([paid('miner', 'stone'), paid('fisherman', 'fish')].map(([plain, more]) => more! - plain!)).toEqual([1, 1]);
  });

  it('has a caravan back sooner', () => {
    const [from, to] = ['template-07', 'template-08'], home = { founded: true, lastCollectedAt: 0 };
    expect(withAndWithout(KEEP.parts.farming!, () => {
      game().dispatchCaravan(from, to, 'wood', 3, false);
      return [game().caravans[caravanRouteKey(from, to)]!.etaMs / 60_000, told.at(-1)];
    }, {
      settlements: { [from]: home, [to]: home }, inventory: { wood: 9 }, villagers: [{ ...GUARD, job: 'miner', world: from, gear: { carrier: 'cart' } }],
    })).toEqual([
      [8, 'The caravan sets out with 3 Wood Logs. Collect its gold in about 8 minutes.'],
      [6, 'The caravan sets out with 3 Wood Logs. Collect its gold in about 6 minutes.'],
    ]);
  });
});

/** a raid is rolled for and brought in: the seconds between the horn and the raiders, and how many came */
function raid(): [warned: number, came: number] {
  useGameStore.setState({ buildings: [0, 1, 2, 3].map((i) => piece(`w${i}`, 'stonewall', 30 + i * 4, 30)), unlocks: [...game().unlocks, 'mining'] });
  worldEnv.time = 0.71;
  raidForce.current = true;
  const tick = () => raidDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, raidCooldown, raidActive, raidLost);
  tick();
  const warned = raidPlan.incoming;
  while (raidPlan.incoming > 0) tick();
  return [warned, homeRaiders().length];
}
const beatenBack = (): number => {
  raid();
  useEnemyStore.getState().clear();
  raidDirector(game(), [], useEnemyStore.getState().spawn, raidCooldown, raidActive, raidLost);
  return game().inventory.iron_ore ?? 0;
};

describe('a raid', () => {
  it('is heard of earlier with the Keep, brings one fewer with the Bull, and leaves more ore behind', () => {
    const [plain, both] = withAndWithout({ ...KEEP.parts.combat, ...BULL.whole }, raid);
    expect([both[0] - plain[0], plain[1] - both[1], both[1] > 1]).toEqual([10, 1, true]);
    expect(withAndWithout(BULL.parts.mining!, beatenBack, { inventory: {} })).toEqual([2, 4]);
    expect(told.some((text) => text.includes('4 Iron Ore'))).toBe(true);
  });

  it('comes a tenth less often with the Dragon', () => {
    const evenings = () => {
      useGameStore.setState({ buildings: [0, 1, 2, 3].map((n) => piece(`w${n}`, 'stonewall', 30 + n * 4, 30)), unlocks: ['mining'] });
      worldEnv.time = 0.76;
      let raids = 0;
      for (let day = 1; day <= 3000; day++) {
        worldEnv.dayCount = day;
        raidPlan.incoming = raidCooldown.current = 0;
        raidDirector(game(), [], useEnemyStore.getState().spawn, raidCooldown, raidActive, raidLost);
        if (raidPlan.incoming > 0) raids++;
      }
      raidPlan.incoming = 0;
      return raids;
    };
    const [plain, less] = withAndWithout(DRAGON.parts.mining!, evenings);
    expect([plain > 200, Math.round((less / plain) * 10) / 10]).toEqual([true, 0.9]);
  });
});

describe('the Dragon', () => {
  it('has its fire do less harm', () => {
    // (the first breath, and the next one, at what is alight already)
    const [plain, less] = withAndWithout(DRAGON.whole, () => {
      const fire = newDragonfire();
      return [1, 2].map(() => { breathe(fire, GREEN_DRAGON); return hurtOf('h'); });
    }, { buildings: [piece('h', 'storehouse', 0, 0)], buildingHp: {} });
    const harm = GREEN_DRAGON.breathDamage;
    expect([plain, less]).toEqual([[harm, harm * 2], [harm * 0.75, harm * 1.5]]);
  });

  it('has the player\'s own engines hit foes harder', () => {
    expect(withAndWithout(DRAGON.parts.combat!, () => {
      const e = Object.assign(foe(0, 1), { hp: 40, maxHp: 40 });
      burst(shotAt(0, 0));
      return 40 - e.hp;
    })).toEqual([6, 7.5]);
  });

  it('has whom one marks shine longer', () => {
    expect(withAndWithout(DRAGON.parts.farming!, () => {
      clearMarks();
      const e = foe(0, 4);
      markSeen([{ foe: e, far: 0 }], e);
      gameClock.advance(16);
      return !!markOf(e.id);
    })).toEqual([false, true]);
  });
});

describe("Cedric's Bull", () => {
  it('has a bandit lose heart sooner, in the world and in a fight that nobody watches', () => {
    const [plain, sooner] = withAndWithout(BULL.parts.smithing!, () => {
      const e = Object.assign(foe(0, 2), { raid: true }) as EnemyData;
      const breaksAt = raidField(game(), [e]).raiders[0].breaksAt;
      return [[2, 3, 4].map((hp) => {
        const he = goes({ ...e, hp, mob: { ...e.mob, fleeing: false } });
        breaksAndRuns(he.data, he.frame.path.current, game());
        return !!he.mob.fleeing;
      }), breaksAt];
    });
    expect([plain, sooner]).toEqual([[[true, false, false], 2], [[true, true, false], 3]]);
  });

  it('has whoever is beaten lie there longer', () => {
    expect(withAndWithout(BULL.parts.building!, () => {
      const e = Object.assign(foe(0, 2), { raid: true, hp: 0 });
      resolveEnemyKill(e, { by: 'melee' });
      const { lies } = e.mob.knock!;
      // (only for the first moment does nothing harm them, however long they are to lie there)
      return [lies, ...[0.5, 1].map((after) => {
        Object.assign(e, { hp: 0 }).mob.knock!.lies = lies! - after;
        resolveEnemyKill(e, { by: 'melee' });
        return e.mob.state === 'dying';
      })];
    }, { buildings: [piece('cell', 'oc6094-2', 40, 40)] })).toEqual([[6, false, true], [9, false, true]]);
  });
});

describe('the Great Salmon', () => {
  it('has the settlements pay more', () => {
    expect(withAndWithout(SALMON.whole, () => { game().collectSettlementYield('template-07'); return game().inventory.gold; }, {
      settlements: { 'template-07': { lastCollectedAt: 0, growthTier: 1 } }, inventory: {}, villagers: [{ ...GUARD, job: 'miner', world: 'template-07' }],
    })).toEqual([21, 26]);
  });

  it('has a fish stay on the hook longer', () => {
    const [plain, longer] = withAndWithout(SALMON.parts.smithing!, biteWindowMs);
    expect(longer - plain).toBe(200);
  });

  it('has a supper cost nothing now and then', () => {
    const FOLK = ['a', 'b'].map((id) => ({ id, name: id, job: 'farmer' }) as Villager);
    const left = () => [0.1, 0.3].map((at, i) => {
      roll = at;
      game().eatSupper(FOLK[i].id);
      return game().inventory.bread;
    });
    expect(withAndWithout(SALMON.parts.combat!, left, { villagers: FOLK, inventory: { bread: 9 }, buildings: [piece('f', 'campfire', 0, 0)] }))
      .toEqual([[8, 7], [9, 8]]);
  });

  it('has more herbs in a patch that grows back', () => {
    const [plain, more] = withAndWithout(SALMON.parts.woodcutting!, () => {
      useGameStore.setState({ nodes: game().nodes.map((n) => ({ ...n, respawnAt: 1, hitsLeft: 0 })) });
      game().tickRespawns();
      return Object.fromEntries(['tree', 'rock', 'herb'].map((kind) => [kind, game().nodes.find((n) => n.kind === kind)?.hitsLeft]));
    });
    expect(more).toEqual({ ...plain, herb: plain.herb! + 2 });
  });
});
