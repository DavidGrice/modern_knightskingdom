// Who sits where at supper: each on a seat of their own, and by the fire when the tables are full.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { BUILDABLE_BY_ID } from './data/buildables';
import { seatByFire } from './fireside';
import { useGameStore } from './store/gameStore';
import { rebuildNav } from './navgrid';
import { placeAtSupper } from './tables';
import type { PlacedBuilding, Villager } from './types';
import { clearAllWorkSignals, setWorkSignal, SHELTER, SUPPER } from './workSignal';

const folk = Array.from({ length: 6 }, (_, i): Villager => ({ id: `v${i}`, name: `V${i}`, job: 'miner' }));
const TABLE: PlacedBuilding = { id: 't1', type: 'long_table', x: 20, z: 10, rot: 0, built: 1 }, FIRE: PlacedBuilding = { id: 'f1', type: 'campfire', x: 0, z: 20, rot: 0, built: 1 };
const NEAR = BUILDABLE_BY_ID.long_table.size[0] / 2 + 0.5;
const wall = (id: string, x: number, z: number, rot: PlacedBuilding['rot'] = 1): PlacedBuilding => ({ id, type: 'palisade', x, z, rot, built: 1 });
const build = (...buildings: PlacedBuilding[]) => { useGameStore.setState({ buildings }); rebuildNav(); };
const goes = (who: Villager) => placeAtSupper(who, { x: 0, z: 0 }, game());
/** they go to supper one after the other, and stay */
const come = (who = folk) => who.map((v) => {
  const place = goes(v);
  if (place) setWorkSignal(v.id, { active: true, targetId: place.name, kind: SUPPER });
  return place;
});

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], villagers: folk });
  build(TABLE, FIRE);
  return () => { vi.restoreAllMocks(); clearAllWorkSignals(); };
});

describe('to supper', () => {
  it('four come to the table, each to a seat of their own, and the others to the fire', () => {
    const places = come();
    expect(places.map((p) => p!.piece)).toEqual(['t1', 't1', 't1', 't1', 'f1', 'f1']);
    expect(places.slice(0, 4).map((p) => p!.seat)).toEqual([0, 1, 2, 3]);
    expect(places[4]).toMatchObject({ at: seatByFire(folk[4], FIRE, game()), about: FIRE });
    expect(places[4]!.seat).toBeUndefined();
    expect(goes(folk[2])).toEqual(places[2]); // (their own is not taken)
  });

  it('whoever has a seat has the same one every evening, whoever comes first', () => {
    expect(come([...folk].reverse()).map((p) => p!.name)).toEqual(['f1', 'f1', 't1:3', 't1:2', 't1:1', 't1:0']);
    clearAllWorkSignals();
    expect(come([folk[3]]).map((p) => p!.name)).toEqual(['t1:3']);
  });

  it('without a fire whoever has none waits until one is free, and it is again when whoever had it is gone, or only runs from the rain', () => {
    build(TABLE);
    expect(come().map((p) => p?.name)).toEqual(['t1:0', 't1:1', 't1:2', 't1:3', undefined, undefined]);
    setWorkSignal('v1', { active: true, targetId: 't1:1', kind: SHELTER });
    expect(goes(folk[5])!.name).toBe('t1:1');
  });

  it('nobody has a seat where there is no room to come to the bench, and they fill one table before the next', () => {
    build(TABLE, wall('w', TABLE.x - NEAR, TABLE.z), { ...TABLE, id: 't2', x: 40 });
    expect(come().map((p) => p!.name)).toEqual(['t1:1', 't1:3', 't2:0', 't2:1', 't2:2', 't2:3']);
  });

  it('they go to the fire when there is no way to the table, and nowhere without one', () => {
    const round = [-2, 0, 2].flatMap((off) => [
      wall(`w${off}`, TABLE.x - 4, TABLE.z + off * 1.4), wall(`e${off}`, TABLE.x + 4, TABLE.z + off * 1.4),
      wall(`n${off}`, TABLE.x + off * 1.4, TABLE.z - 4, 0), wall(`s${off}`, TABLE.x + off * 1.4, TABLE.z + 4, 0),
    ]);
    build(TABLE, FIRE, ...round);
    expect(come().map((p) => p!.name)).toEqual(folk.map(() => 'f1'));
    build(TABLE, ...round);
    expect(come()).toEqual(folk.map(() => null));
  });

  it('there is no place without a table or a fire that is built, at home', () => {
    build({ ...TABLE, built: 0.5 }, { ...FIRE, world: 'template-04' });
    expect(come()).toEqual(folk.map(() => null));
  });
});
