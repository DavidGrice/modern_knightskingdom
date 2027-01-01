// The Lion Gate: a gate like the others, but with a post for a guard on each of its towers, and one that a ram has to work at.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { withoutBuildings } from './buildingRecords';
import { gameClock } from './clock';
import { BUILDABLE_BY_ID, maxHpFor } from './data/buildables';
import { GUARD } from './data/posts';
import { shapeOf } from './data/shapes';
import { stationAt, stationsOn } from './data/stations';
import { warningLeadTime } from './directors/raidTiming';
import { fortState, refreshFort } from './fort';
import { guardsPost, postLadders, wayTo } from './guardPost';
import { ramCheck } from './siege';
import { roomFor } from './solidGeometry';
import { solidsIn } from './solids';
import { useGameStore } from './store/gameStore';
import type { PlacedBuilding, Villager } from './types';
import { onTheWay } from './wayUp';

const GATE: PlacedBuilding = { id: 'b7', type: 'lion_gate', x: 40, z: 40, rot: 0, built: 1 };
const guard = (id: string, stationId: string): Villager => ({ id, name: id, job: 'defender', stationId });

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [GATE], villagers: [] });
});
afterEach(() => vi.restoreAllMocks());

describe('its posts', () => {
  it('are two, one on either tower, by a name that goes with the gate', () => {
    expect(stationsOn(GATE).map(({ id }) => [id, stationAt(id)])).toEqual([['b7/left', { building: 'b7', side: -1 }], ['b7/right', { building: 'b7', side: 1 }]]);
    expect(stationsOn({ id: 'b8', type: 'tower' })).toEqual([{ id: 'b8', side: 0 }]);
    expect(stationsOn({ id: 'b9', type: 'gate' })).toEqual([]);
    expect(guardsPost(game(), { stationId: 'b7' })).toBeNull();
  });

  it('are up behind the battlements, looking out, and one climbs to each from behind the gate through no stone', () => {
    for (const rot of [0, 1, 2, 3] as const) {
      useGameStore.setState({ buildings: [{ ...GATE, rot }] });
      const [left, right] = stationsOn(GATE).map(({ id }) => guardsPost(game(), { stationId: id, loadout: 'bow' })!);
      expect(Math.hypot(left.at.x - right.at.x, left.at.z - right.at.z)).toBeGreaterThan(6);
      for (const up of [left, right]) {
        expect(up.at.y).toBeGreaterThan(5);
        const way = wayTo(game(), up), spots = Array.from({ length: Math.ceil(way.long / 0.1) }, (_, i) => onTheWay(way, i * 0.1, true));
        expect(spots.filter(({ x, y, z }) => !roomFor(solidsIn(null), [], x, z, { r: GUARD.r - 0.11, low: y + GUARD.step, high: y + GUARD.tall }))).toEqual([]);
        // (behind: away from where he looks)
        const [foot] = way.corners;
        expect((foot.x - up.at.x) * Math.sin(up.at.yaw) + (foot.z - up.at.z) * Math.cos(up.at.yaw)).toBeGreaterThan(1);
      }
    }
  });

  it('have a ladder each, give a longer warning before a raid, and are free again when the gate goes', () => {
    const villagers = [guard('ada', 'b7/left'), guard('wat', 'b7/right')];
    const before = warningLeadTime(game());
    useGameStore.setState({ villagers });
    expect(postLadders(game()).map(({ id, what }) => [id, what])).toEqual([['b7/left', 'Lion Gate'], ['b7/right', 'Lion Gate']]);
    const one = warningLeadTime({ ...game(), villagers: villagers.slice(0, 1) }), both = warningLeadTime(game());
    expect(one).toBeGreaterThan(before);
    expect(both).toBeGreaterThanOrEqual(one);
    expect(withoutBuildings(game(), ['b7']).villagers.map(({ stationId }) => stationId)).toEqual([null, null]);
  });
});

it('lets one through when it is open, and closes a ring of walls when it is shut', () => {
  const way = (open: boolean) => shapeOf('lion_gate', open).blocks.some(([x0, y0, z0, x1, , z1]) => x0 < 0 && x1 > 0 && z0 < 0 && z1 > 0 && y0 < 1);
  expect([way(true), way(false)]).toEqual([false, true]);
  // (a yard of palisade, two of its runs and a half taken by the gate, which is as wide as five squares of the grid)
  const [wide] = BUILDABLE_BY_ID.lion_gate.size;
  expect(wide).toBeCloseTo(10, 6);
  const at = (id: string, x: number, z: number, rot: 0 | 1): PlacedBuilding => ({ id, type: 'mc005', x, z, rot, built: 1 });
  const yard = [
    { ...GATE, x: 1, z: -13 }, at('n1', -8, -13, 0), at('n2', 10, -13, 0),
    ...[-8, 0, 8].flatMap((a) => [at(`s${a}`, a, 13, 0), at(`w${a}`, -13, a, 1), at(`e${a}`, 13, a, 1)]),
    ...[[-13, -13], [13, -13], [-13, 13], [13, 13]].map(([x, z], i): PlacedBuilding => ({ id: `c${i}`, type: 'mc003', x, z, rot: 0, built: 1 })),
  ];
  useGameStore.setState({ buildings: yard, gateOpen: { b7: false } });
  refreshFort(true);
  expect([fortState.enclosed, fortState.doors]).toEqual([true, 1]);
  useGameStore.setState({ buildings: yard.slice(1) });
  refreshFort(true);
  expect(fortState.enclosed).toBe(false);
});

it('stands up to a ram until three quarters of it are gone, where another gate bursts at the first blow', () => {
  let now = 1e6;
  vi.spyOn(gameClock, 'now').mockImplementation(() => now);
  const blows = (type: string) => {
    useGameStore.setState({ buildings: [{ ...GATE, type }], gateOpen: { b7: false }, buildingHp: {} });
    let many = 0;
    while (!game().gateOpen.b7 && many < 100) { now += 1000; many++; ramCheck('raider_ram', { x: GATE.x, z: GATE.z, yaw: 0, long: 1.2 }); }
    return many;
  };
  expect(blows('gate')).toBe(1);
  expect(blows('lion_gate')).toBe(Math.ceil((maxHpFor('lion_gate') * 0.75) / 12) + 1);
  expect(game().buildings[0].type).toBe('lion_gate');
  expect(game().buildingHp.b7).toBeGreaterThan(0);
});
