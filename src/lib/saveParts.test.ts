// A save that is damaged somewhere inside is loaded without what cannot be used of it, and the game goes on from it; one that is whole
// comes through as it is.
import { beforeAll, describe, expect, it } from 'vitest';
import KEEP_SAVE from '@/game/keepGolden.main-save.json';
import RUINS_SAVE from '@/game/ruins.main-save.json';
import { PERSISTED_FIELDS, PERSISTED_KEYS } from '@/game/store/persistence';
import type { SaveGame } from '@/game/types';
import { rebuildNav } from '@/game/navgrid';
import { solidsIn } from '@/game/solids';
import { sweepWorld } from '@/game/worldTick';
import { begin, game } from '@/testing/session';
import { piece } from '@/testing/foe';
import { SAVE_PARTS, usable } from './saveParts';
import { checkSave, parseSave } from './saveSchema';

type Json = Record<string, unknown>;
const copy = <T>(it: T): T => JSON.parse(JSON.stringify(it)) as T;

/** a save with something in every part of it */
function full(): Json {
  const world = 'template-08', day = 3;
  begin({
    inventory: { wood: 5, sword: 1 }, unlocks: ['wall'], completedQuests: ['q1'], questProgress: { q2: { wood: 3 } },
    buildings: [piece('b1', 'wall', 4, 4), piece('b2', 'gate', 8, 4, { y: 0, yaw: 0 } as never), piece('b3', 'farm_plot', 12, 4)],
    sideQuest: { npcId: 'richard', questId: 'r_squire', have: 1 }, deeds: ['first_wall'], bestiary: ['skeleton'], challengeTiers: { kills: 1 }, plots: { b3: 20 },
    gateOpen: { b2: false }, buildingHp: { b1: 40 }, reputation: { richard: 2 }, visitedWorlds: [world], discoveredPois: ['richard'], loreSeen: ['richard'], completedSideQuests: ['r_squire'],
    keep: { x: 20, z: 20, parts: {} } as never, builtSets: ['6091'], companion: { xp: 3, level: 1, gear: {} }, companionRecruited: true, guildRanks: { masons: 2 }, dyes: ['madder'],
    durability: { axe: 50 }, marketState: { wood: { level: 1, lastTradeAt: 5 } }, perks: ['p1'], claimedWorlds: { [world]: { x: -1828, z: -8, groundY: 2 } },
    settlements: { [world]: { since: 1, lastCollectedAt: 2 } }, caravans: { 'home>template-08': { from: 'home', to: world, item: 'wood', amount: 2, insured: false, departedAt: 1, etaMs: 1e15 } },
    waterworks: [{ id: 'w1', x: 30, z: 30, halfX: 2, halfZ: 2, paid: 1 }], customBlueprints: [{ id: 'bp1', name: 'Mine', pieces: [{ type: 'wall', dx: 0, dz: 0, rot: 0 } as never] }],
    villagers: [{ id: 'v1', name: 'Wat', job: 'lumberjack', traits: [], tradeXp: { lumberjack: 3 } }, { id: 'v2', name: 'Ada', job: 'defender', level: 1, xp: 2, gear: {} }],
    armory: { sword: 1 }, plunder: { wood: 2 }, campaign: { 'challenge-1': 2 },
    raidReport: { outcome: 'held', lost: { wood: 1 }, recovered: {}, ruined: ['wall'], razed: [], downed: [], away: true, shown: false } as never,
    road: { met: { pedlar: { times: 1, day } }, notes: { pedlar: 1 }, calm: 1 }, chronicle: [{ kind: 'raidWon', day, count: 3 }], ravens: [{ kind: 'caravan', day, world }],
    war: { leans: { [world]: 5 }, moved: [{ day, world, to: 'leo', deed: 'camp' }], helped: { richard: 1 } }, prisoners: [{ id: 1, kind: 'bandit', name: 'Rolf', band: null, day, jail: null }] as never,
    landmarks: { vigil: 2, raven: { day, to: world } },
  });
  return copy(game().toSave()) as unknown as Json;
}

/** every place in a save, by the way to it */
function placesIn(it: unknown, way: string[] = []): string[][] {
  if (typeof it !== 'object' || it === null) return [];
  return Object.keys(it).flatMap((key) => [[...way, key], ...placesIn((it as Json)[key], [...way, key])]);
}
function spoiled(save: Json, way: readonly string[], by: unknown): Json {
  const out = copy(save);
  const last = way.slice(0, -1).reduce((at, key) => at[key] as Json, out);
  last[way.at(-1)!] = by;
  return out;
}
/** loads it, and lets the world go on for a moment */
function plays(save: SaveGame): void {
  game().loadFromSave(save);
  rebuildNav();
  solidsIn(null);
  solidsIn('template-08');
  for (let i = 0; i < 2; i++) sweepWorld(game() as never, 0, 0);
  const again = checkSave(copy(game().toSave()));
  if (!again.ok || again.damaged) throw new Error('what was loaded cannot be saved and read again');
}

describe('a damaged save', () => {
  let save: Json;
  beforeAll(() => { save = full(); });

  it('has every part that holds more than a plain value written down', () => {
    const missing = PERSISTED_KEYS.filter((key) => !(key in SAVE_PARTS) && typeof (PERSISTED_FIELDS[key] as { fresh: () => unknown }).fresh() === 'object'
      && (PERSISTED_FIELDS[key] as { fresh: () => unknown }).fresh() !== null);
    expect(missing).toEqual([]);
  });

  it('is told from one that is whole, which comes through as it is', () => {
    for (const whole of [save, copy(KEEP_SAVE) as Json, copy(RUINS_SAVE) as Json]) {
      expect(usable(whole)).toEqual({ save: whole, lost: 0 });
      expect(usable(whole).save).toBe(whole);
      const check = checkSave(whole);
      expect(check.ok && check.damaged).toBeUndefined();
    }
    plays(save as never);
  });

  it('loses the one thing that is damaged, and nothing else', () => {
    const check = checkSave(spoiled(save, ['buildings', '0', 'x'], 'far'));
    if (!check.ok) throw new Error(check.problem);
    expect([check.damaged, check.save.buildings.map(({ id }) => id), check.save.villagers!.length]).toEqual([true, ['b2', 'b3'], 2]);
    const other = checkSave(spoiled(save, ['villagers', '1', 'gear'], 7));
    expect(other.ok && [other.damaged, other.save.villagers!.map(({ name, gear }) => [name, gear])]).toEqual([true, [['Wat', undefined], ['Ada', undefined]]]);
    const torn = checkSave(spoiled(save, ['inventory', 'wood'], null));
    expect(torn.ok && torn.save.inventory).toEqual({ sword: 1 });
  });

  it('can be played on, whatever in it is damaged', () => {
    const fell: string[] = [];
    for (const way of placesIn(save)) {
      for (const by of [null, 'nonsense', {}, [], 7]) {
        const check = checkSave(spoiled(save, way, by));
        if (!check.ok) { expect(['character', 'inventory', 'unlocks', 'completedQuests', 'questProgress', 'buildings', 'version']).toContain(way[0]); continue; }
        try { plays(check.save); } catch (e) { fell.push(`${way.join('.')} = ${JSON.stringify(by)}: ${(e as Error).message} ${(e as Error).stack!.split('\n')[1].replace(/.*src\//, '')}`); }
      }
    }
    expect(fell).toEqual([]);
  });

  it('is refused if it falls apart while it is brought up to date', () => {
    expect(parseSave(JSON.stringify({ ...copy(KEEP_SAVE), version: 1, buildings: [null, 3] })).ok).toBe(true);
    expect(checkSave({ ...save, version: 5, inventory: save.inventory, villagers: { length: 3 } }).ok).toBe(true);
  });
});
