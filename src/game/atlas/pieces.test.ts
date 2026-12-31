// What is built on a map: that every piece of the catalogue is known, and lies there as it stands.
import { describe, expect, it } from 'vitest';
import type { Built, BuiltKind } from '@/lib/land';
import { BUILDABLE_BY_ID } from '../data/buildables';
import { sizeOf } from '../data/dressing';
import { KEEP_SOCKETS } from '../data/keep';
import type { SocketSite } from '../sites/sites';
import type { PlacedBuilding } from '../types';
import { emptyMap, PIECE_SEEN, setPiece, whatIsBuilt, whatIsSetOut, type OnMap } from './pieces';

const HERE = { x: 0, z: 0, turn: 0 };
/** what a piece is on a map: `built` of a kind, a tree, a plate that others stand on, a piece of road, or nothing */
function seen(type: string): string | null {
  const on = emptyMap();
  setPiece(on, type, HERE);
  return on.built[0]?.kind ?? (on.trees.length ? 'a tree' : on.patches.length ? 'a floor' : on.plates.length ? 'a road' : null);
}
const kindsOf = ({ built }: OnMap): Partial<Record<BuiltKind, number>> => built.reduce<Partial<Record<BuiltKind, number>>>((many, { kind }) => ({ ...many, [kind]: (many[kind] ?? 0) + 1 }), {});
const placed = (type: string, more: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id: type, type, x: 10, y: 0, z: 20, rot: 0, ...more }) as PlacedBuilding;

describe('a piece of the catalogue on a map', () => {
  it('is known by its name, whichever it is, and nothing is known that is not there', () => {
    const named = Object.keys(BUILDABLE_BY_ID).filter((id) => !id.startsWith('gen_'));
    expect(named.length).toBeGreaterThan(50);
    expect(named.filter((id) => !(id in PIECE_SEEN))).toEqual([]);
    expect(Object.keys(PIECE_SEEN).filter((id) => !(id in BUILDABLE_BY_ID))).toEqual([]);
  });

  it('is what one takes it for from above', () => {
    expect(['hut', 'tavern', 'forge', 'palisade', 'stonewall', 'gate', 'gatehouse', 'tower', 'mc003', 'farmplot', 'tree', 'keep', 'cannon', 'oc6098b2'].map(seen))
      .toEqual(['house', 'house', 'house', 'fence', 'wall', 'gate', 'gate', 'tower', 'tower', 'field', 'a tree', 'a floor', 'engine', 'keep']);
    expect(['campfire', 'torch', 'bed', 'long_table', 'barrel', 'banner', 'no_such_piece', 'gen_no_such_brick'].map(seen)).toEqual(Array(8).fill(null));
  });

  it('is a wall, if it is a loose brick, as soon as it is high and long enough to be one', () => {
    const loose = Object.keys(BUILDABLE_BY_ID).filter((id) => id.startsWith('gen_')), many = (what: string | null) => loose.filter((id) => seen(id) === what);
    expect(seen('gen_34_l300100')).toBe('brick');
    expect(seen('gen_00_l300500')).toBeNull(); // (as high, and one stud wide)
    expect(seen('gen_l4109610')).toBe('a road');
    for (const id of many('brick')) expect(BUILDABLE_BY_ID[id].size[1]).toBeGreaterThan(0.3);
    // most of them are neither: what is as low as a plate is no wall, and what is as small as a cone is not to be seen
    expect(many('brick').length).toBeGreaterThan(20);
    expect(many(null).length).toBeGreaterThan(many('brick').length);
    expect(many('keep')).toEqual(['gen_oc6098-2', 'gen_oc6098b2']); // (Leo's castle, all of it in one piece)
  });

  it('lies there as it stands: as large, turned and as far grown', () => {
    const on = emptyMap(), [wide, , deep] = BUILDABLE_BY_ID.hut.size, [across] = BUILDABLE_BY_ID.tree.size;
    whatIsBuilt(on, [placed('hut', { rot: 1 }), placed('tree', { scale: 1.5 })], []);
    expect(on.built).toEqual([{ kind: 'house', x: 10, z: 20, turn: expect.any(Number), halfX: wide / 2, halfZ: deep / 2 }]);
    expect(Math.abs(Math.sin(on.built[0].turn))).toBeCloseTo(1, 9);
    expect(on.trees).toEqual([{ x: 10, z: 20, r: expect.closeTo((Math.max(across, BUILDABLE_BY_ID.tree.size[2]) * 1.5) / 2, 9) }]);
  });

  it('is a site until it is built, but for a floor', () => {
    const on = emptyMap();
    whatIsBuilt(on, [placed('hut', { built: 0.4 }), placed('keep', { built: 0.4 }), placed('forge', { built: 1 })], []);
    expect(on.built.map(({ kind }) => kind)).toEqual(['site', 'house']);
    expect(on.patches.map(({ kind }) => kind)).toEqual(['floor']);
  });

  it('is the same thing at every look, as long as nobody touches it', () => {
    const hut = placed('hut'), look = (): Built => { const on = emptyMap(); whatIsBuilt(on, [hut], []); return on.built[0]; };
    expect(look()).toBe(look());
  });
});

describe('a castle that is raised piece by piece', () => {
  const site: SocketSite = {
    id: 'keep', world: null, layout: 'grandKeep', x: 60, z: 70,
    parts: { nw: 'corner_turret', n: 'wall_crenel', s: 'gatehouse', hall: 'great_hall', e: 'wall_low', w: 'wall_low' }, built: { nw: 1, n: 1, s: 1, hall: 1, e: 0.5, w: 0 }, ruined: { w: 1 },
  } as unknown as SocketSite;

  it('has its foundation, and on that what stands on its sockets, what is being raised, and none that is a ruin', () => {
    const on = emptyMap();
    whatIsBuilt(on, [], [site]);
    expect(on.patches.map(({ kind }) => kind)).toEqual(['floor']);
    expect(kindsOf(on)).toEqual({ tower: 1, wall: 1, gate: 1, keep: 1, site: 1 });
    const hall = on.built.find(({ kind }) => kind === 'keep')!, nw = KEEP_SOCKETS.find(({ id }) => id === 'nw')!;
    expect([hall.x, hall.z]).toEqual([60, 70]);
    expect(on.built.find(({ kind }) => kind === 'tower')).toMatchObject({ x: 60 + nw.x, z: 70 + nw.z });
  });

  it('is not laid out a second time by its foundation, and an outlaws\' stronghold has none', () => {
    const on = emptyMap();
    whatIsBuilt(on, [placed('keep', { x: 60, z: 70 }), placed('keep', { x: -60, z: 70 })], [site, { ...site, id: 'band', layout: 'stronghold', x: 0, parts: {}, built: {} }]);
    expect(on.patches).toHaveLength(2); // (the site's, and one that has no castle yet)
  });
});

describe('what is set out in a world', () => {
  it('is on the map where it is set down, turned with what it is a part of', () => {
    const on = emptyMap(), [wide, , deep] = sizeOf('tent');
    whatIsSetOut(on, [{ x: 100, z: 50, yaw: Math.PI / 2, of: [{ what: 'tent', x: 3, z: 1, yaw: 0.5 }, { what: 'barrel', x: 0, z: 0 }, { what: 'bush', x: 0, z: 0 }] }]);
    // (a quarter turn to the left takes what is 3 m to its east 3 m to the north)
    expect(on.built).toEqual([{ kind: 'tent', x: expect.closeTo(101, 9), z: expect.closeTo(47, 9), turn: Math.PI / 2 + 0.5, halfX: wide / 2, halfZ: deep / 2 }]);
    expect(on.trees).toHaveLength(1);
  });
});
