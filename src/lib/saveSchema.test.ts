import { describe, expect, it } from 'vitest';
import { checkSave, MAX_SAVE_LENGTH, migrateSave, parseSave, REQUIRED_SAVE_FIELDS, SAVE_MIGRATIONS, SAVE_VERSION } from './saveSchema';
import { PERSISTED_FIELDS, PERSISTED_KEYS, applySave, freshPersisted } from '@/game/store/persistence';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig, ChestplateTier, DefenderLoadout, PlacedBuilding, SaveGame } from '@/game/types';
import { COUNTED, standard } from '@/game/crafting/designs';
import { settled } from '@/game/crafting/pieces';
import { PLATFORM } from '@/game/challengeGrounds/plan';
import { CAMPAIGN } from '@/game/data/campaign';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { within } from '@/game/solidGeometry';
import { solidsIn } from '@/game/solids';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { turned } from '@/game/realm/plan';
import type { MeleeTier } from '@/game/data/melee';
import KEEP_SAVE from '@/game/keepGolden.main-save.json';
import RUINS_SAVE from '@/game/ruins.main-save.json';
import { mulberry32, pickWith } from './rng';
import SIZES_V4 from './pieceSizes.v4.json';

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
    // (of an old save nobody told how large its pieces were: it gets those of then)
    expect(parseSave(JSON.stringify(unversioned))).toEqual({ ok: true, save: { ...JSON.parse(JSON.stringify(save)), sizes: SIZES_V4 } });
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
    const brought = (more: Partial<SaveGame>) => migrateSave(old(more), SAVE_MIGRATIONS, 3) as unknown as SaveGame;

    it('the plot as one, by whole steps of 14 m, with all that is on it', () => {
      const on = [piece('a', 'stonewall', plot.x + 2, plot.z + 2), piece('b', 'mc007', plot.x - 13, plot.z + 14, { rot: 0, yaw: 0.3 })];
      const elsewhere = { x: 1000, z: 1000, groundY: 30 };
      const { claimedWorlds, buildings } = brought({ claimedWorlds: { 'challenge-2': plot, 'template-01': elsewhere }, buildings: on });
      expect(claimedWorlds).toEqual({ 'challenge-2': { ...plot, x: plot.x - 70 }, 'template-01': elsewhere });
      expect(Math.abs(claimedWorlds!['challenge-2'].x - (II - 38))).toBeLessThanOrEqual(7);
      expect(buildings).toEqual(on.map((b) => ({ ...b, x: b.x - 70 })));
    });

    it("what is off the plot by itself, turned the other way about, and Richard's own pieces to where his challenge has them now", () => {
      // (where his challenge had them then)
      const now = [{ type: 'c4_cannon', x: -30, z: -42, rot: 2 as const }, { type: 'c4_catapult', x: -4, z: -62, rot: 0 as const }];
      const engines = now.map((e) => piece(e.type, e.type, IV - e.x, e.z - 4200, { rot: e.rot, world: 'challenge-4' }));
      const jail = piece('jail', 'c6_jail', II - 14, -4288, { yaw: 1.4, gift: true });
      const { buildings } = brought({
        // (his cannon stands on the player's plot there)
        claimedWorlds: { 'challenge-2': plot, 'challenge-4': { x: engines[0].x + 2, z: engines[0].z, groundY: 20 } }, buildings: [jail, ...engines],
      });
      expect(buildings[0]).toEqual({ ...jail, x: II + 14, rot: 3, yaw: -1.4 });
      expect(buildings.slice(1).map(({ type, x, z, rot }) => ({ type, x: x - IV, z: z + 4200, rot }))).toEqual(now);
    });

    it('and nothing that stands anywhere else; a damaged save is told for one as ever', () => {
      const elsewhere = [piece('h', 'stonewall', 4, 6, { world: null }), piece('w', 'stonewall', 1002, 1004, { world: 'template-01' })];
      expect(brought({ buildings: elsewhere }).buildings).toEqual(elsewhere);
      expect(checkSave({ ...old({}), buildings: 'none', claimedWorlds: 'none' })).toEqual({ ok: false, problem: 'its buildings is missing or damaged' });
      expect(checkSave({ ...old({}), buildings: [null], claimedWorlds: { 'challenge-2': null } }).ok).toBe(true);
    });
  });

  describe('let what stands on a challenge ground down to the meadow with its road (version 3)', () => {
    const middle = (k: number) => 650 * (k - 1) - 4200;
    const piece = (k: number, id: string, x: number, z: number, y: number): PlacedBuilding =>
      ({ id, type: 'stonewall', x: middle(k) + x, z: z - 4200, y, rot: 0, built: 1, world: `challenge-${k}` });
    const plotAt = (k: number, x: number, z: number, groundY: number) => ({ x: middle(k) + x, z: z - 4200, groundY });
    const brought = (more: Partial<SaveGame>) =>
      migrateSave(JSON.parse(JSON.stringify({ ...realSave(), version: 3, ...more })), SAVE_MIGRATIONS, 4) as unknown as SaveGame;

    it('the plot on it with all it holds, and what is off the plot', () => {
      const { claimedWorlds, buildings } = brought({
        claimedWorlds: { 'challenge-1': plotAt(1, 0, -87, 5.723), 'challenge-3': plotAt(3, 37, -6, 20.032) },
        buildings: [piece(1, 'a', 4, -80, 5.723), piece(3, 'b', 40, 0, 22.832), piece(3, 'on the raised platform', 5, -22, 44.608)],
      });
      expect(claimedWorlds).toEqual({ 'challenge-1': plotAt(1, 0, -87, 0.512), 'challenge-3': plotAt(3, 37, -6, 0.512) });
      expect(buildings.map((b) => b.y)).toEqual([0.512, 3.312, 25.088]);
    });

    it('and leaves what stands on the meadow, however high it is built, and all that is elsewhere', () => {
      const kept: Partial<SaveGame> = {
        claimedWorlds: { 'challenge-1': plotAt(1, 60, 0, 0), 'challenge-5': plotAt(5, 0, -110, 0), 'template-04': { x: 1900, z: 1267, groundY: 26.094 } },
        buildings: [
          piece(1, 'a tower on it', 62, 0, 8.4), piece(5, 'another', 3, -112, 21), piece(5, 'the jail', 10, -106, 0),
          { ...piece(1, 'at home', 0, 0, 30), world: null }, { ...piece(4, 'in the Siege Camp', 0, 0, 26.094), world: 'template-04' },
          { id: 'of no height', type: 'mc009', x: middle(2), z: -4200, rot: 0, world: 'challenge-2' },
        ],
      };
      const { claimedWorlds, buildings } = brought(kept);
      expect({ claimedWorlds, buildings }).toEqual(kept);
    });
  });

  describe('make the pieces as large as their models are (version 4)', () => {
    const piece = (id: string, type: string, y: number, more: Partial<PlacedBuilding> = {}): PlacedBuilding =>
      ({ id, type, x: 0, z: 0, y, rot: 0, built: 1, world: null, ...more });
    const old = (more: Partial<SaveGame>) => JSON.parse(JSON.stringify({ ...realSave(), sizes: undefined, version: 4, ...more })) as Record<string, unknown>;
    const loaded = (more: Partial<SaveGame>) => {
      const check = checkSave(old(more));
      if (!check.ok) throw new Error(check.problem);
      useGameStore.getState().loadFromSave(check.save);
      return useGameStore.getState();
    };

    it('and whatever stood on one stands on it still', () => {
      // a brick on a barrel (it was a metre high), one on that, and a wall on the Crossbow tower
      const stood = [
        piece('b1', 'barrel', 0), piece('b2', 'gen_26_l300300', 1), piece('b3', 'gen_26_l300300', 1.42),
        piece('b4', 'oc6098-5', 0, { x: 20 }), piece('b5', 'mc006', 2.726, { x: 20 }),
      ];
      const [barrel, brick, tower] = ['barrel', 'gen_26_l300300', 'oc6098-5'].map((type) => BUILDABLE_BY_ID[type].size[1]);
      expect(loaded({ buildings: stood }).buildings.map((b) => +b.y!.toFixed(4))).toEqual([0, barrel, +(barrel + brick).toFixed(4), 0, tower]);
    });

    it('a rack of weapons stays a rack, wherever one is kept: the piece it was made of is the tower it had been shrunk from', () => {
      const pieces = [{ type: 'oc6094-1', dx: 1, dz: 0, rot: 0 as const }, { type: 'barrel', dx: 0, dz: 0, rot: 0 as const }];
      const st = loaded({
        buildings: [piece('b1', 'oc6094-1', 0), piece('b2', 'oc6094-1', 0, { x: 9, baseType: 'oc6094-1', built: 0, ruin: true }), piece('b3', 'oc6094-2', 0, { x: 30 })],
        customBlueprints: [{ id: 'yard', name: 'Yard', pieces }],
      });
      expect(st.buildings.map((b) => [b.type, b.baseType])).toEqual([['weapons_rack', undefined], ['weapons_rack', 'weapons_rack'], ['oc6094-2', undefined]]);
      expect(st.customBlueprints).toEqual([{ id: 'yard', name: 'Yard', pieces: [{ ...pieces[0], type: 'weapons_rack' }, pieces[1]] }]);
      expect(BUILDABLE_BY_ID.weapons_rack.name).toBe('Weapons Rack');
    });

    it('and a damaged save is told for one as ever', () => {
      expect(checkSave({ ...old({}), buildings: 'none' })).toEqual({ ok: false, problem: 'its buildings is missing or damaged' });
      expect(checkSave({ ...old({}), buildings: [null, 3], customBlueprints: [null, { id: 'x' }, { id: 'y', pieces: 'none' }] }).ok).toBe(true);
      const { customBlueprints: _b, ...none } = old({});
      expect('customBlueprints' in migrateSave(none)).toBe(false);
    });
  });

  describe('let what stands on a challenge ground down to the ground that is laid anew there (version 8)', () => {
    const middle = (k: number) => 650 * (k - 1) - 4200;
    const piece = (k: number, id: string, x: number, z: number, y: number, type = 'stonewall'): PlacedBuilding =>
      ({ id, type, x: middle(k) + x, z: z - 4200, y, rot: 0, built: 1, world: `challenge-${k}` });
    const plotAt = (k: number, x: number, z: number, groundY: number) => ({ x: middle(k) + x, z: z - 4200, groundY });
    const brought = (more: Partial<SaveGame>) => migrateSave(JSON.parse(JSON.stringify({ ...realSave(), version: 8, ...more })), SAVE_MIGRATIONS, 9) as unknown as SaveGame;

    it('the plot with all that is on it, each piece as high over it as before', () => {
      const { claimedWorlds, buildings } = brought({
        claimedWorlds: { 'challenge-1': plotAt(1, 30, -87, 0.512), 'challenge-2': plotAt(2, 60, 10, 0) },
        buildings: [piece(1, 'a', 32, -80, 0.512), piece(1, 'on that', 32, -80, 5.132), piece(2, 'b', 62, 12, 0)],
      });
      expect(claimedWorlds).toEqual({ 'challenge-1': plotAt(1, 30, -87, 0), 'challenge-2': plotAt(2, 60, 10, 0) });
      expect(buildings).toEqual([piece(1, 'a', 32, -80, 0), piece(1, 'on that', 32, -80, 4.62), piece(2, 'b', 62, 12, 0)]);
    });

    it('to a place beside the castle, or the platform, if some of it would be in them now, by steps that keep it on its grids', () => {
      for (const [k, x, z, y] of [[1, 4, 60, 0.512], [3, 32, -19, 25.088], [5, -6, -34, 0], [6, 10, -18, 0], [4, -3, 44, 0.512]] as const) {
        const { claimedWorlds, buildings: [a, b] } = brought({ claimedWorlds: { [`challenge-${k}`]: plotAt(k, x, z, y) }, buildings: [piece(k, 'a', x + 2, z - 3, y), piece(k, 'b', x - 9, z + 9, y + 4.62)] });
        const { origin } = WORLD_DESTINATION_BY_ID[`challenge-${k}`], plot = claimedWorlds![`challenge-${k}`], [east, south] = [plot.x - origin.x - x, plot.z - origin.z - z];
        expect([east % 14, south % 14, plot.groundY].map(Math.abs)).toEqual([0, 0, 0]);
        expect([a.x - plot.x, a.z - plot.z, a.y, b.x - plot.x, b.z - plot.z, b.y]).toEqual([2, -3, 0, -9, 9, 4.62]);
        // clear of the castle and of the platform, as they stand there
        expect(within(solidsIn(`challenge-${k}`).filter(({ shape }) => shape.reach > 5), plot.x, plot.z, 14).filter((s) => Math.max(Math.abs(s.x - plot.x), Math.abs(s.z - plot.z)) < 14)).toEqual([]);
        expect(Math.hypot(east, south)).toBeLessThan(60);
      }
      // one that only comes near them, with nothing built there, stays
      expect(brought({ claimedWorlds: { 'challenge-1': plotAt(1, 20, 60, 0) } }).claimedWorlds).toEqual({ 'challenge-1': plotAt(1, 20, 60, 0) });
    });

    it("Richard's pieces to where his challenges have them, the cannon back up onto the platform, and whatever else is off the plot to the field", () => {
      const { buildings } = brought({
        claimedWorlds: { 'challenge-4': plotAt(4, -30, -42, 0.512) },
        buildings: [
          piece(4, 'cannon', -30, -42, 0.512, 'c4_cannon'), piece(4, 'catapult', -4, -62, 0.512, 'c4_catapult'), piece(3, 'up there', 33, -17.5, 25.088, 'c3_cannon'),
          piece(3, 'by its old edge', 8, -20, 25.088, 'c3_cannon'), piece(2, 'the wall', -40, -48, 0.512, 'c2_wall'), piece(2, 'a cart', 3, 40, 0.512, 'warcart'), piece(5, 'jail', 10, -106, 0, 'c5_jail'),
        ],
      });
      const at = Object.fromEntries(buildings.map(({ id, x, y, z, world }) => [id, [x - WORLD_DESTINATION_BY_ID[world!].origin.x, y, z + 4200]]));
      const engine = (type: string) => { const { x, z } = CAMPAIGN['challenge-4'].engines!.find((e) => e.type === type)!; return [x, z]; };
      expect([[at.cannon[0], at.cannon[2]], [at.catapult[0], at.catapult[2]]].map((spot) => spot.map((v) => +v!.toFixed(4)))).toEqual([engine('c4_cannon'), engine('c4_catapult')]);
      expect(at['up there']).toEqual([33, PLATFORM.top, -17.5]);
      expect(at['by its old edge']).toEqual([0, 0.07, -20]);
      expect([at['the wall'], at['a cart'], at.jail]).toEqual([[-40, 0, -48], [14, 0, 40], [10, 0, -106]]);
      const { trigger } = CAMPAIGN['challenge-3'].steps.find((step) => step.trigger && 'place' in step.trigger)!;
      expect(at['up there'][1]).toBeGreaterThan((trigger as { floor: number }).floor); // (so the third challenge knows it for done)
    });

    it('and nothing that stands anywhere else; a damaged save is told for one as ever', () => {
      const elsewhere = [{ ...piece(1, 'h', 0, 0, 3), world: null }, { ...piece(1, 'w', 0, 0, 3), world: 'template-01' }];
      const claimedWorlds = { 'template-01': { x: 1000, z: 1000, groundY: 30 } };
      expect(brought({ buildings: elsewhere, claimedWorlds })).toMatchObject({ buildings: elsewhere, claimedWorlds });
      expect(checkSave({ ...realSave(), version: 8, buildings: 'none', claimedWorlds: 'none' })).toEqual({ ok: false, problem: 'its buildings is missing or damaged' });
      expect(checkSave({ ...realSave(), version: 8, buildings: [null], claimedWorlds: { 'challenge-2': null } }).ok).toBe(true);
    });
  });

  it('write down the plates with the crest as what they have always looked like, gold, and touch nothing else (version 7)', () => {
    const plate = { ...standard('chestplate', 'crested'), metal: 'silver', id: 'm1', condition: 100, at: 'v1' } as const;
    const sword = { ...standard('sword', 'crested'), id: 'm2', condition: 100, at: 'satchel' }, steel = { ...plate, id: 'm3', metal: 'steel' };
    const { pieces } = migrateSave({ ...realSave(), version: 7, pieces: [plate, sword, steel, null, 7] as never }) as unknown as { pieces: unknown[] };
    expect(pieces).toEqual([{ ...plate, metal: 'gold' }, sword, steel, null, 7]);
    // (once it is of this game a silver one is what somebody chose)
    expect(migrateSave({ ...realSave(), pieces: [plate] as never })).toMatchObject({ pieces: [plate] });
    const { pieces: _p, ...none } = realSave();
    expect('pieces' in migrateSave({ ...none, version: 7 })).toBe(false);
  });

  describe('make each weapon, shield, helmet and chestplate one of its own (version 5)', () => {
    const old = (more: Partial<SaveGame>) => JSON.parse(JSON.stringify({ ...realSave(), pieces: undefined, version: 5, ...more })) as Record<string, unknown>;
    const brought = (more: Partial<SaveGame>) => migrateSave(old(more)) as unknown as SaveGame;
    const said = (save: SaveGame) => save.pieces!.map((p) => `${p.at}: ${p.plan} ${p.metal} ${p.kind}${p.condition < 100 ? ` at ${p.condition}` : ''}`);

    it('wherever it is, of what the forge has always made it', () => {
      expect(said(brought({
        inventory: { wood: 9, sword_legendary: 1, halberd: 1, longbow: 1, sword: 2, sword_rune: 1 }, armory: { chestplate_crested: 1, sword: 0 },
        villagers: [
          { id: 'v3', name: 'Ada', job: 'defender', loadout: 'sword_shield', loadoutTier: 'forged', gear: { helmet: true, chestplate: true } },
          { id: 'v4', name: 'Bo', job: 'idle', loadout: 'bow', gear: { helmet: false, chestplate: 'forged', carrier: 'cart' } },
        ],
        companion: { xp: 0, level: 0, loadout: 'halberd' }, durability: { sword: 40, axe: 3 },
      }))).toEqual([
        'satchel: base iron sword', 'satchel: base iron sword', 'satchel: legendary gold sword at 40', 'satchel: base iron halberd', 'satchel: base iron longbow',
        'armory: crested gold chestplate',
        'v3: forged blued sword', 'v3: base iron shield', 'v3: base iron helmet', 'v3: base iron chestplate',
        'v4: base iron crossbow', 'v4: forged blued chestplate', 'tam: base iron halberd',
      ]);
    });

    it('and of two that were blunt together only one is: the other is in hand', () => {
      const { pieces, durability } = brought({ inventory: { sword: 2, spear: 1 }, durability: { sword: 0, spear: 0, axe: 0 } });
      expect([pieces!.map((p) => p.condition), durability]).toEqual([[0, 100, 0], { sword: 100, spear: 0, axe: 0 }]);
    });

    it('of thousands of saves loses nothing, and leaves nothing for the game to put right when it loads one', () => {
      const rnd = mulberry32(6), some = <T>(...of: T[]) => pickWith(rnd, of);
      const stock = () => Object.fromEntries(COUNTED.filter(() => rnd() < 0.4).map(([item]) => [item, some(0, 1, 1, 2, 5)]));
      const armed = () => ({
        loadout: some(undefined, 'sword_shield', 'halberd', 'bow') as DefenderLoadout | undefined, loadoutTier: some(undefined, 'forged', 'crested', 'legendary') as MeleeTier | undefined,
        gear: some(undefined, { helmet: some(true, false), chestplate: some<boolean | ChestplateTier>(true, false, 'iron', 'forged', 'crested') }),
      });
      const base = old({}), start = freshPersisted(null, 'normal');
      for (let n = 0; n < 4000; n++) {
        const save = {
          ...base, inventory: { ...stock(), wood: 3 }, armory: some(undefined, stock()), durability: some(undefined, { sword: some(0, 30, 100), halberd: some(0, 55), axe: 12 }),
          villagers: some(undefined, [1, 2, 3].map((id) => ({ id: `v${id}`, name: 'x', job: 'idle', ...armed() }))),
          companion: some(undefined, { xp: 0, level: 0, ...armed(), loadoutTier: undefined, loadout: some(undefined, 'halberd', 'sword_shield') }),
        };
        const check = checkSave(save);
        if (!check.ok) throw new Error(check.problem);
        const loaded = applySave(check.save), { inventory, armory = {}, villagers = [], companion } = save;
        expect(loaded).toMatchObject({ inventory, armory, villagers, ...(companion && { companion }) });
        // (nobody has worn anything since)
        const { pieces, durability } = { ...loaded, ...settled(start, loaded) };
        expect(pieces).toBe(loaded.pieces);
        expect(durability).toBe(loaded.durability);
        // and a save whose pieces are gone comes to the same, by the counts
        expect(settled(start, { ...loaded, pieces: [], durability: { ...save.durability } })).toMatchObject({ pieces, durability });
      }
    });

    it('nor of the saves there are of old games', () => {
      for (const real of [KEEP_SAVE, RUINS_SAVE]) {
        const check = checkSave(JSON.parse(JSON.stringify(real)));
        expect(check.ok && [check.save.pieces, check.save.inventory]).toEqual([[], real.inventory]);
      }
    });

    it('and one that is damaged, or asks for a million swords, holds nobody up', () => {
      expect(brought({ inventory: { sword: 1e300, spear: -4, shield: 'x' as never, helmet: 1 } }).pieces).toHaveLength(1001);
      expect(checkSave({ ...old({}), armory: 3, villagers: [null, { id: 'v1', gear: 7 }], companion: 'no', durability: [] }).ok).toBe(true);
    });
  });

  describe('take what is in one of the eight worlds along to where the realm has it now (version 9)', () => {
    const was = (k: number) => 1000 + 300 * (k - 1); // (they lay 300 m apart)
    const piece = (id: string, world: string | null, x: number, z: number, more: Partial<PlacedBuilding> = {}): PlacedBuilding =>
      ({ id, type: 'stonewall', x, z, y: 21.5, rot: 0, built: 1, world, ...more });
    const brought = (more: Partial<SaveGame>) => {
      const { buildings, claimedWorlds, cultivatedPlots } = migrateSave(JSON.parse(JSON.stringify({ ...realSave(), version: 9, ...more })), SAVE_MIGRATIONS, 10) as unknown as SaveGame;
      return { buildings, claimedWorlds, cultivatedPlots };
    };

    it('the plot, what is built on it and what is planted, as far from the middle of that world as ever', () => {
      expect(brought({
        claimedWorlds: { 'template-01': { x: was(1) + 42, z: 1056, groundY: 21.5 } }, buildings: [piece('a', 'template-01', was(1) + 44, 1058), piece('b', 'template-08', was(8) - 4, 996, { rot: 3, yaw: 0.3 })],
        cultivatedPlots: { field: { id: 'field', x: was(4) + 3, z: 1005, halfX: 2, halfZ: 5, world: 'template-04' } } as never,
      })).toEqual({
        claimedWorlds: { 'template-01': { x: 972 + 42, z: -904 + 56, groundY: 21.5 } },
        buildings: [piece('a', 'template-01', 972 + 44, -904 + 58), piece('b', 'template-08', -1828 - 4, -8 - 4, { rot: 3, yaw: expect.closeTo(0.3, 9) as unknown as number })],
        cultivatedPlots: { field: { id: 'field', x: -1432 + 3, z: -1436 + 5, halfX: 2, halfZ: 5, world: 'template-04' } },
      });
    });

    it('turned with the three worlds that are turned', () => {
      // 10 m east and 3 m south of the middle, looking north
      const at = (k: number) => piece(`${k}`, `template-0${k}`, was(k) + 10, 1003, { rot: 0, yaw: 0 }), half = Math.PI / 2;
      expect(brought({ buildings: [at(5), at(6), at(7)] }).buildings.map(({ x, z, rot, yaw }) => [x, z, rot, Math.abs(yaw!) > 3 ? Math.PI : yaw])).toEqual([
        [-800 - 10, 680 - 3, 2, Math.PI], [-48 - 3, 1800 + 10, 3, expect.closeTo(-half, 9)], [-148 + 3, -1484 - 10, 1, expect.closeTo(half, 9)],
      ]);
      const fields = { f: { id: 'f', x: was(6), z: 1000, halfX: 2, halfZ: 5, world: 'template-06' } } as never;
      expect(brought({ cultivatedPlots: fields }).cultivatedPlots).toEqual({ f: { id: 'f', x: -48, z: 1800, halfX: 5, halfZ: 2, world: 'template-06' } });
    });

    it('stands where the maps of the worlds have been put: a piece in front of each captain is in front of them still', () => {
      for (let k = 1; k <= 8; k++) {
        const { origin, quarters = 0 } = WORLD_DESTINATION_BY_ID[`template-0${k}`], off = turned({ x: 6, z: -14 }, quarters);
        const [b] = brought({ buildings: [piece('a', `template-0${k}`, was(k) + 6, 1000 - 14)] }).buildings;
        expect([b.x, b.z]).toEqual([origin.x + off.x, origin.z + off.z]);
        // and what stood on both of the grids that he builds on, which meet every 14 m, does so still
        const on = brought({ buildings: [piece('b', `template-0${k}`, 14 * Math.round(was(k) / 14 + 3), 14 * 75)] }).buildings[0];
        expect([on.x % 14, on.z % 14].map(Math.abs)).toEqual([0, 0]);
      }
    });

    it('and leaves all that is at home and elsewhere; a damaged save is told for one as ever', () => {
      const kept = {
        buildings: [piece('h', null, 4, 6), piece('c', 'challenge-2', -3512, -4250), piece('g', 'queens-gardens', 50, 760)],
        claimedWorlds: { 'challenge-2': { x: -3512, z: -4250, groundY: 0 } }, cultivatedPlots: { f: { id: 'f', x: 20, z: 5, halfX: 2, halfZ: 2 } } as never,
      };
      expect(brought(kept)).toEqual(kept);
      const old = { ...realSave(), version: 9 };
      expect(checkSave({ ...old, buildings: 'none' })).toEqual({ ok: false, problem: 'its buildings is missing or damaged' });
      expect(checkSave({ ...old, buildings: [null, { world: 'template-01' }], claimedWorlds: { 'template-01': null }, cultivatedPlots: 3 }).ok).toBe(true);
    });
  });
});
