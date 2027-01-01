// Who comes to live with the player: the first six for beds and buildings, the others where life is good.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { lifeIn } from './contentment';
import { homeVillagers, LATER_NAMES, MAX_VILLAGERS, VILLAGER_NAMES, villagerRequirement } from './data/villagers';
import { PHASES } from './data/phases';
import { rollDay } from './dayRollover';
import { worldEnv } from './env';
import { FIRST_FOLK, freeName, GOOD_LIFE, nextComer } from './newcomers';
import { useGameStore } from './store/gameStore';
import type { PlacedBuilding, Villager } from './types';

const PASS = 'template-07';
const folk = (n: number, more: Partial<Villager> = {}): Villager[] => Array.from({ length: n }, (_, i) => ({ id: `${more.world ?? 'home'}${i}`, name: `Wat ${more.world ?? ''}${i}`, job: 'miner', ...more }));
const pieces = (type: string, n: number, more: (i: number) => Partial<PlacedBuilding> = () => ({})): PlacedBuilding[] => (
  Array.from({ length: n }, (_, i) => ({ id: `${type}${i}`, type, x: 200 + 4 * i, z: 200, rot: 0, built: 1, ...more(i) }) as PlacedBuilding)
);
const come = () => { game().checkVillagerArrival(); return homeVillagers(game().villagers).length; };

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playOnDemand').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [], villagers: [], chronicle: [] });
  Object.assign(worldEnv, { time: 0.5, dayCount: 9 });
  return () => { vi.restoreAllMocks(); Object.assign(worldEnv, { time: 0.5, dayCount: 0 }); };
});

describe('at home', () => {
  /** `n` people with a bed for one more and all the buildings that takes */
  const homestead = (n: number, good: boolean) => useGameStore.setState({
    villagers: folk(n, { ateOn: 9 }),
    buildings: [...pieces('hut', n + 1, (i) => (good && i < n ? { owner: `home${i}` } : {})), ...pieces('torch', villagerRequirement(n + 1).buildings), ...(good ? pieces('campfire', 1, () => ({ x: 300 })) : [])],
  });

  it('the first six ask only for a bed and enough buildings', () => {
    homestead(FIRST_FOLK - 1, false);
    expect(nextComer(game())).toMatchObject({ life: null, comes: true });
    expect(come()).toBe(FIRST_FOLK);
  });

  it('the seventh comes only where life is good, and then one a day, until twelve live there', () => {
    homestead(FIRST_FOLK, false);
    expect(lifeIn(null, game())).toBeLessThan(GOOD_LIFE);
    expect([nextComer(game())!.comes, come()]).toEqual([false, FIRST_FOLK]);
    homestead(FIRST_FOLK, true);
    expect(lifeIn(null, game())).toBeGreaterThanOrEqual(GOOD_LIFE);
    expect(come()).toBe(FIRST_FOLK + 1);
    const { chronicle } = game();
    homestead(FIRST_FOLK + 1, true);
    expect([chronicle.at(-1)?.kind ?? chronicle[0].kind, come()]).toEqual(['newcomer', FIRST_FOLK + 1]); // (not the same day)
    worldEnv.dayCount = 10;
    expect(come()).toBe(FIRST_FOLK + 2);
    homestead(MAX_VILLAGERS, true);
    expect([nextComer(game()), come()]).toEqual([null, MAX_VILLAGERS]);
  });

  it('each has a name of their own', () => {
    const names = [...VILLAGER_NAMES, ...LATER_NAMES];
    expect(new Set(names).size).toBe(names.length);
    // (in the largest settlements that there can be, too)
    expect(names.length).toBeGreaterThanOrEqual(MAX_VILLAGERS + 3 * (PHASES.at(-1)!.folk - 3));
    expect(freeName(names.slice(0, 8).map((name) => ({ id: name, name, job: 'idle' })))).toBe(names[8]);
  });
});

describe('in a settlement', () => {
  const settled = (beds: number, more: PlacedBuilding[] = []) => useGameStore.setState({
    settlements: { [PASS]: { since: 0, lastCollectedAt: 0 } }, villagers: folk(3, { world: PASS }),
    buildings: [...pieces('hut', beds, (i) => ({ world: PASS, ...(i < 3 && { owner: `${PASS}${i}` }) })), ...more],
  });
  const there = () => game().villagers.filter((v) => v.world === PASS).length;

  it('somebody moves in as a day begins, where a bed is free and life is good', () => {
    settled(3);
    rollDay();
    expect(there()).toBe(3);
    settled(4);
    rollDay();
    expect([there(), game().villagers.at(-1)]).toEqual([4, expect.objectContaining({ name: VILLAGER_NAMES[0], job: 'idle', world: PASS })]);
    // (beds at home are none of theirs, and in the open they are not content)
    useGameStore.setState({ villagers: folk(3, { world: PASS }), buildings: pieces('hut', 8) });
    rollDay();
    expect(there()).toBe(3);
  });

  it('until six live there', () => {
    settled(9);
    for (let day = 0; day < 6; day++) {
      rollDay();
      // (each of them takes the next hut)
      useGameStore.setState((st) => ({ buildings: st.buildings.map((b, i) => ({ ...b, owner: st.villagers[i]?.id })) }));
    }
    expect(there()).toBe(PHASES[0].folk);
  });
});
