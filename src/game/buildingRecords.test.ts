// What is filed under a building's id goes when the building does (buildingRecords.ts): its hit points, its gate, its
// crop, the defender posted on it. A load hands the ids of buildings that are gone out again, and the next piece built
// used to come by whatever was left of the last.
import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from './store/gameStore';
import { buildUndo } from './store/storeCounters';
import { withoutBuildings, withoutOrphans, type BuildingRecords } from './buildingRecords';
import { MERCHANT_CAMP_STATION } from './data/trade';
import { MAX_LAND_TIER } from './data/buildables';
import type { CharacterConfig, PlacedBuilding, SaveGame, Villager, VillagerJob } from './types';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const at = (id: string, type: string, x: number, more: Partial<PlacedBuilding> = {}): PlacedBuilding =>
  ({ id, type, x, z: 0, y: 0, rot: 0, built: 1, world: null, ...more });
const guard = (id: string, stationId?: string | null): Villager => ({ id, name: id, job: 'defender', stationId });

/** b1 stands whole; b2, the newest piece, has something of everything filed under it */
const HOLDING: BuildingRecords = {
  buildings: [at('b1', 'tower', 0), at('b2', 'tower', 10)],
  buildingHp: { b1: 40, b2: 7 },
  gateOpen: { b1: false, b2: false },
  plots: { b1: 12, b2: 30 },
  villagers: [guard('v1', 'b1'), guard('v2', 'b2'), guard('v3', 'keep:nw'), guard('v4', MERCHANT_CAMP_STATION), guard('v5', null)],
};
/** nothing of b2 left anywhere, and all of b1's as it was */
const WITHOUT_B2: Partial<BuildingRecords> = {
  buildingHp: { b1: 40 }, gateOpen: { b1: false }, plots: { b1: 12 },
  villagers: [guard('v1', 'b1'), guard('v2', null), ...HOLDING.villagers.slice(2)],
};
const records = () => {
  const { buildingHp, gateOpen, plots, villagers } = game();
  return { buildingHp, gateOpen, plots, villagers };
};

beforeEach(() => {
  game().newGame(HERO);
  useGameStore.setState({ ...HOLDING, nodes: [], landTier: MAX_LAND_TIER, unlocks: ['smithing', 'mining', 'building2'] });
});

describe('a building goes with everything filed under it', () => {
  it.each<[string, () => void]>([
    ['pulled down', () => game().removeBuilding('b2')],
    ['undone', () => { buildUndo.placeHistory = [['b2']]; game().undoLast(); }],
    ['smashed', () => game().damageBuilding('b2', 1000)],
    ['razed by a lost raid', () => game().wreckPieces([], ['b2'])],
    ['cleared with the wrecking tool', () => { game().setDemolishRect({ minX: 9, maxX: 11, minZ: -1, maxZ: 1 }); game().demolishArea(); }],
  ])('%s', (_how, go) => {
    go();
    expect(game().buildings.map((b) => b.id)).toEqual(['b1']);
    expect(records()).toEqual(WITHOUT_B2);
  });

  it('left a ruin, or picked up to be moved, it has not gone: its guard and its gate wait for it', () => {
    game().damageBuilding('b2', 1000, undefined, true);
    expect(game().buildings.at(-1)).toMatchObject({ id: 'b2', ruin: true });
    expect([game().gateOpen.b2, game().villagers[1].stationId, game().buildingHp.b2]).toEqual([false, 'b2', undefined]);
    game().pickupBuilding('b1');
    expect(game().buildingHp.b1).toBe(40);
    expect(game().finishMove(-10, 0, 0)).toBe(true);
    expect([game().buildingHp.b1, game().gateOpen.b1, game().plots.b1, game().villagers[0].stationId]).toEqual([40, false, 12, 'b1']);
  });

  it('what has nothing of it is left as it is, the same object, so nobody reading it is woken', () => {
    const next = withoutBuildings(HOLDING, ['b9']);
    for (const key of ['buildingHp', 'gateOpen', 'plots', 'villagers'] as const) expect(next[key], key).toBe(HOLDING[key]);
    const loaded = withoutOrphans(HOLDING);
    for (const key of ['buildingHp', 'gateOpen', 'plots', 'villagers'] as const) expect(loaded[key], key).toBe(HOLDING[key]);
  });
});

describe('a loaded game', () => {
  const reload = (change: Partial<SaveGame> = {}) => game().loadFromSave(JSON.parse(JSON.stringify({ ...game().toSave(), ...change })));

  it('the first piece built after a reload is a new one, though it has the id of one pulled down before', () => {
    game().removeBuilding('b2');
    reload();
    game().addItems({ stone: 100, plank: 100 }, 'grant');
    useGameStore.setState({ nodes: [] });
    expect(game().placeBuilding('tower', 20, 0, 0)).toBe(true);
    expect(game().buildings.at(-1)!.id).toBe('b2'); // (the id is handed out again: that is the trap)
    expect(records()).toEqual(WITHOUT_B2);
  });

  it('is rid of what a save from before this kept of buildings long gone', () => {
    reload({ buildings: [HOLDING.buildings[0]] });
    expect(records()).toEqual(WITHOUT_B2);
  });

  it('a villager in a trade the game does not have is idle, not the end of the world tick', () => {
    reload({ villagers: [guard('v1', 'b1'), { id: 'v2', name: 'v2', job: 'alchemist' as VillagerJob }] });
    expect(game().villagers.map((v) => v.job)).toEqual(['defender', 'idle']);
    expect(() => game().tickVillagers(1)).not.toThrow();
  });
});
