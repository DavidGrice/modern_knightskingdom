// A settlement as it stands before whoever comes there: from the day of its founding to the last of its phases.
import { beforeEach, expect, it, vi } from 'vitest';

const LEVEL = 2;
vi.mock('./ground', async (real) => ({ ...(await real<typeof import('./ground')>()), isLaid: () => true, visitedGroundAt: () => LEVEL, visitedValley: () => ({ holds: () => true }) }));

import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { footprintsMeet, sizeFor } from './data/buildables';
import { FORTIFIED, PHASES, PLANS } from './data/phases';
import { placesIn } from './data/worlds';
import { SETTLEMENT_FOUNDING } from './data/settlements';
import { rollDay } from './dayRollover';
import { worldEnv } from './env';
import { layTown } from './growing';
import { useGameStore } from './store/gameStore';

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  Object.assign(worldEnv, { time: 0.5, dayCount: 9 });
  return () => { vi.restoreAllMocks(); Object.assign(worldEnv, { time: 0.5, dayCount: 0 }); };
});
const found = (world: string) => {
  const { cost, requiredQuestId } = SETTLEMENT_FOUNDING[world], { plot } = placesIn(world);
  begin({ destination: world, inventory: cost, completedSideQuests: [requiredQuestId], buildings: [] });
  game().foundSettlement(world, plot.x, plot.z, LEVEL);
};

it.each(Object.keys(SETTLEMENT_FOUNDING))('%s grows from a camp through every phase, and nothing is built twice', (world) => {
  found(world);
  const s = () => game().settlements[world], here = () => game().buildings.filter((b) => b.world === world);
  layTown(world);
  expect([s().laid, here().length, here().every((b) => b.built === 1 && b.gift && b.y === LEVEL)]).toEqual([0, PLANS[0].length, true]);
  for (let tier = 1; tier < PHASES.length; tier++) {
    // (the second by an errand, the others by what the player pays)
    useGameStore.setState(({ settlements }) => ({ settlements: { ...settlements, [world]: tier > 1 ? { ...s(), growing: { to: tier, day: worldEnv.dayCount } } : { ...s(), growthTier: 1 } } }));
    layTown(world);
    const sites = here().filter((b) => b.built === 0).length;
    expect(sites, PHASES[tier].name).toBeGreaterThan(5);
    layTown(world);
    expect(here().filter((b) => b.built === 0)).toHaveLength(sites);
    rollDay();
    expect([s().growthTier, s().laid, s().growing, here().every((b) => b.built === 1)]).toEqual([tier, tier, undefined, true]);
  }
  expect(game().chronicle.filter(({ kind }) => kind === 'grown').map(({ count }) => count)).toEqual(PHASES.slice(1).map((_, i) => i + 1));
  // (no tree is in a wall of stone)
  const walls = here().filter(({ type }) => PLANS[FORTIFIED].some((p) => p.fixed && p.type === type));
  for (const n of game().nodes.filter((node) => node.world === world)) for (const w of walls) expect(footprintsMeet(w, sizeFor(w.type, w.rot), n, [1, 1]), n.id).toBe(false);
});

it('leaves everything of the player\'s where it is, and builds none of it again', () => {
  const world = 'template-08', { plot } = placesIn(world);
  found(world);
  const own = [{ id: 'own1', type: 'well', x: plot.x - 6, z: plot.z - 6 }, { id: 'own2', type: 'tavern', x: plot.x + 7, z: plot.z - 6 }].map((b) => ({ ...b, y: LEVEL, rot: 0 as const, built: 1, world }));
  useGameStore.setState({ buildings: own });
  useGameStore.setState(({ settlements }) => ({ settlements: { ...settlements, [world]: { ...settlements[world], growthTier: 3 } } }));
  layTown(world);
  const here = game().buildings;
  expect(own.map(({ id }) => here.find((b) => b.id === id))).toEqual(own);
  expect(here.filter(({ type }) => type === 'well' || type === 'tavern')).toHaveLength(2);
  for (const b of here) for (const o of own) if (b.id !== o.id) expect(footprintsMeet(b, sizeFor(b.type, b.rot), o, sizeFor(o.type, o.rot)), b.type).toBe(false);
});

it('waits as long as raiders are there', () => {
  const world = 'template-08';
  found(world);
  useGameStore.setState(({ settlements }) => ({ settlements: { ...settlements, [world]: { ...settlements[world], siege: { day: 9, at: 0, house: 'leo', band: null } } } }));
  layTown(world);
  expect([game().buildings, game().settlements[world].laid]).toEqual([[], undefined]);
});
