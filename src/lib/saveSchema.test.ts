import { describe, expect, it } from 'vitest';
import { checkSave, MAX_SAVE_LENGTH, migrateSave, parseSave, REQUIRED_SAVE_FIELDS, SAVE_MIGRATIONS, SAVE_VERSION } from './saveSchema';
import { PERSISTED_FIELDS, PERSISTED_KEYS } from '@/game/store/persistence';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig, PlacedBuilding, SaveGame } from '@/game/types';
import { CAMPAIGN } from '@/game/data/campaign';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };

function realSave(): SaveGame {
  useGameStore.getState().newGame(HERO);
  return useGameStore.getState().toSave();
}

describe('the save check', () => {
  it('requires exactly the fields loadFromSave takes with no default, each of the kind a fresh game gives it', () => {
    const raw = PERSISTED_KEYS.filter((k) => (PERSISTED_FIELDS[k] as { load?: string }).load === 'raw');
    expect(Object.keys(REQUIRED_SAVE_FIELDS).sort()).toEqual([...raw].sort());
    for (const k of raw) {
      if (k === 'character') continue; // a fresh store has none yet; every save has one
      const fresh = (PERSISTED_FIELDS[k] as { fresh: () => unknown }).fresh();
      expect(REQUIRED_SAVE_FIELDS[k as keyof typeof REQUIRED_SAVE_FIELDS]).toBe(Array.isArray(fresh) ? 'list' : 'record');
    }
  });

  it('passes a save the game wrote, as an object and as its JSON', () => {
    const save = realSave();
    expect(save.version).toBe(SAVE_VERSION);
    expect(checkSave(save)).toEqual({ ok: true, save });
    expect(parseSave(JSON.stringify(save))).toEqual({ ok: true, save: JSON.parse(JSON.stringify(save)) });
    const { version: _v, ...unversioned } = save;
    expect(checkSave(unversioned).ok).toBe(true); // every save this game wrote has one; none is taken as the first
  });

  it('refuses what cannot be loaded, saying why', () => {
    const save = realSave() as unknown as Record<string, unknown>;
    expect(parseSave('{"version":1,"charac')).toEqual({ ok: false, problem: 'it is not valid JSON' });
    expect(parseSave('[]')).toEqual({ ok: false, problem: 'it is not a save at all' });
    expect(parseSave('null')).toEqual({ ok: false, problem: 'it is not a save at all' });
    expect(parseSave(' '.repeat(MAX_SAVE_LENGTH + 1))).toEqual({ ok: false, problem: 'it is far too large' });
    expect(checkSave({ ...save, version: '1' })).toEqual({ ok: false, problem: 'its version is not a number' });
    // the fraction and the zero first: before the fix they pass the check, so the test fails there rather than hanging
    // on the -1e300 its migration loop never left
    for (const version of [0.5, 0, -1, -1e300]) {
      expect(parseSave(JSON.stringify({ ...save, version })))
        .toEqual({ ok: false, problem: `its version is not one the game ever wrote (${version})` });
    }
    expect(checkSave({ ...save, version: -Infinity }).ok).toBe(false);
    expect(checkSave({ ...save, version: SAVE_VERSION + 1 }))
      .toEqual({ ok: false, problem: `it was made by a newer version of the game (save version ${SAVE_VERSION + 1})`, newer: true });
    for (const [k, kind] of Object.entries(REQUIRED_SAVE_FIELDS)) {
      const { [k]: _gone, ...without } = save;
      expect(checkSave(without)).toEqual({ ok: false, problem: `its ${k} is missing or damaged` });
      expect(checkSave({ ...save, [k]: null })).toEqual({ ok: false, problem: `its ${k} is missing or damaged` });
      expect(checkSave({ ...save, [k]: kind === 'list' ? {} : [] })).toEqual({ ok: false, problem: `its ${k} is missing or damaged` });
    }
  });
});

describe('the migrations (F-09)', () => {
  it('bring an older save up a step at a time, in order, and leave one already there as it is', () => {
    const steps = {
      1: (s: Record<string, unknown>) => ({ ...s, trail: [...(s.trail as number[]), 1] }),
      2: (s: Record<string, unknown>) => ({ ...s, trail: [...(s.trail as number[]), 2] }),
      3: (s: Record<string, unknown>) => ({ ...s, trail: [...(s.trail as number[]), 3] }),
    };
    expect(migrateSave({ version: 1, trail: [] }, steps, 4)).toEqual({ version: 4, trail: [1, 2, 3] });
    expect(migrateSave({ version: 2, trail: [] }, steps, 4)).toEqual({ version: 4, trail: [2, 3] });
    expect(migrateSave({ trail: [] }, steps, 3)).toEqual({ version: 3, trail: [1, 2] }); // no version: the first
    const current = { version: 4, trail: [] };
    expect(migrateSave(current, steps, 4)).toBe(current);
  });

  it('and the save check runs them: what it hands on is at SAVE_VERSION', () => {
    const save = realSave();
    const { version: _v, ...unversioned } = save; // the oldest a save can be: the first
    expect(parseSave(JSON.stringify(unversioned))).toEqual({ ok: true, save: JSON.parse(JSON.stringify(save)) });
  });

  it('G-06 · bring a save from before the plunder ledger (version 1) up with an empty one, which loads as none taken', () => {
    const { version: _v, plunder: _p, ...old } = realSave();
    expect('plunder' in old).toBe(false);
    for (const v1 of [{ ...old, version: 1 }, old]) {
      const check = checkSave(JSON.parse(JSON.stringify(v1)));
      expect(check.ok && [check.save.version, check.save.plunder]).toEqual([SAVE_VERSION, {}]);
      useGameStore.getState().recordPlunder({ wood: 3 });
      useGameStore.getState().loadFromSave(check.ok ? check.save : (null as never));
      expect(useGameStore.getState().plunder).toEqual({});
    }
    // a ledger already there is kept as it is
    expect(SAVE_MIGRATIONS[1]({ version: 1, plunder: { stone: 4 } })).toEqual({ version: 1, plunder: { stone: 4 } });
    const kept = { ...realSave(), plunder: { stone: 4 } };
    useGameStore.getState().loadFromSave(JSON.parse(JSON.stringify(kept)));
    expect(useGameStore.getState().toSave().plunder).toEqual({ stone: 4 });
  });

  describe('take what stands on a challenge ground along to where its spot of the map went (version 2)', () => {
    const [II, IV] = [-4200 + 650, -4200 + 3 * 650]; // the middles of the second and the fourth
    const plot = { x: II + 38, z: -4250, groundY: 20 };
    const piece = (id: string, type: string, x: number, z: number, more: Partial<PlacedBuilding> = {}): PlacedBuilding =>
      ({ id, type, x, z, y: 20, rot: 1, built: 1, world: 'challenge-2', ...more });
    const old = (more: Partial<SaveGame>) => JSON.parse(JSON.stringify({ ...realSave(), version: 2, ...more })) as Record<string, unknown>;
    const brought = (more: Partial<SaveGame>): SaveGame => {
      const check = checkSave(old(more));
      if (!check.ok) throw new Error(check.problem);
      return check.save;
    };

    it('the plot as one, by whole steps of 14 m, with all that is on it', () => {
      const on = [piece('a', 'stonewall', plot.x + 2, plot.z + 2), piece('b', 'mc007', plot.x - 13, plot.z + 14, { rot: 0, yaw: 0.3 })];
      const elsewhere = { x: 1000, z: 1000, groundY: 1 };
      const { claimedWorlds, buildings } = brought({ claimedWorlds: { 'challenge-2': plot, 'template-01': elsewhere }, buildings: on });
      expect(claimedWorlds).toEqual({ 'challenge-2': { ...plot, x: plot.x - 70 }, 'template-01': elsewhere });
      expect(Math.abs(claimedWorlds!['challenge-2'].x - (II - 38))).toBeLessThanOrEqual(7);
      expect(buildings).toEqual(on.map((b) => ({ ...b, x: b.x - 70 })));
    });

    it("what is off the plot by itself, turned the other way about, and Richard's own pieces to where his challenge has them now", () => {
      const engines = CAMPAIGN['challenge-4'].engines!.map((e) => piece(e.type, e.type, IV - e.x, e.z - 4200, { rot: e.rot, world: 'challenge-4' }));
      const jail = piece('jail', 'c6_jail', II - 14, -4288, { yaw: 1.4, gift: true });
      const { buildings } = brought({
        // (his cannon stands on the player's plot there)
        claimedWorlds: { 'challenge-2': plot, 'challenge-4': { x: engines[0].x + 2, z: engines[0].z, groundY: 20 } }, buildings: [jail, ...engines],
      });
      expect(buildings[0]).toEqual({ ...jail, x: II + 14, rot: 3, yaw: -1.4 });
      expect(buildings.slice(1).map(({ type, x, z, rot }) => ({ type, x: x - IV, z: z + 4200, rot }))).toEqual(CAMPAIGN['challenge-4'].engines);
    });

    it('and nothing that stands anywhere else; a damaged save is told for one as ever', () => {
      const elsewhere = [piece('h', 'stonewall', 4, 6, { world: null }), piece('w', 'stonewall', 1002, 1004, { world: 'template-01' })];
      expect(brought({ buildings: elsewhere }).buildings).toEqual(elsewhere);
      expect(checkSave({ ...old({}), buildings: 'none', claimedWorlds: 'none' })).toEqual({ ok: false, problem: 'its buildings is missing or damaged' });
      expect(checkSave({ ...old({}), buildings: [null], claimedWorlds: { 'challenge-2': null } }).ok).toBe(true);
    });
  });
});
