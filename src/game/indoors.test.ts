// Where one finds whoever is in a house: in the tavern on their own seat, and everywhere else out of each other's way.
import { beforeEach, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin } from '@/testing/session';
import { INTERIOR_RESIDENTS } from './data/cast/interiorResidents';
import { INTERIORS, enterSpawnFor, pocketFor } from './data/interiors';
import { standingIn } from './indoors';
import { seatsIn, SEATS_INSIDE } from './seats';
import type { PlacedBuilding, Villager } from './types';
import { comeOut, registerVillagerMob, resetVillagerMobs, villagerMobs } from './villagerMobs';

const FOLK = Array.from({ length: 14 }, (_, i): Villager => ({ id: `v${i}`, name: `Wat ${i}`, job: i === 3 ? 'defender' : 'miner' }));
const TAVERN: PlacedBuilding = { id: 'p1', type: 'tavern', x: 20, z: 0, rot: 0, built: 1 };
const goIn = (id: string, house = TAVERN) => { registerVillagerMob(id, 0, 0).indoors = house.id; return standingIn(house, id); };

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [TAVERN], villagers: FOLK });
  return () => { vi.restoreAllMocks(); resetVillagerMobs(); };
});

it('whoever has a seat in the tavern is on it, whoever came in before them, and the others stand', () => {
  const seats = seatsIn(TAVERN), folk = FOLK.filter((v) => v.job !== 'defender'), at = new Map([...folk].reverse().map(({ id }) => [id, goIn(id)!]));
  expect(seats).toHaveLength(SEATS_INSIDE);
  expect(folk.map(({ id }) => seats.findIndex(({ x, z }) => at.get(id)!.seat?.x === x && at.get(id)!.seat?.z === z))).toEqual(folk.map((_, i) => (i < SEATS_INSIDE ? i : -1)));
  // nobody on anybody else, nor on her who keeps it, nor on whoever comes in
  const { localX, localZ } = INTERIOR_RESIDENTS.tavern, room = pocketFor('tavern', 'p1');
  const all = [...at.values(), { x: room.x + localX, z: room.z + localZ }, enterSpawnFor(INTERIORS.tavern, room)];
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.7);
});

it('a seat is as high as a bench, and looks to the table, over which somebody sits who looks back', () => {
  const seats = seatsIn(TAVERN);
  for (const { y } of seats) expect(y).toBeCloseTo(0.42, 2);
  for (const [i, { x, z, yaw }] of seats.entries()) {
    const other = seats[i ^ 1];
    expect(Math.hypot(x - other.x, z - other.z)).toBeLessThan(3);
    expect((other.x - x) * -Math.sin(yaw) + (other.z - z) * -Math.cos(yaw)).toBeGreaterThan(1.5);
  }
  expect(seatsIn({ ...TAVERN, type: 'storehouse' })).toEqual([]);
});

it('they stay where they are until they come out, and in a house without tables everybody stands', () => {
  const first = goIn('v12');
  for (const { id } of FOLK) goIn(id);
  expect(standingIn(TAVERN, 'v12')).toBe(first);
  comeOut('v12');
  expect(standingIn(TAVERN, 'v12')).toBeNull();
  const stores = { ...TAVERN, id: 's1', type: 'storehouse' };
  expect([goIn('v0', stores)?.seat, villagerMobs.v0.spot]).toEqual([undefined, 0]);
});
