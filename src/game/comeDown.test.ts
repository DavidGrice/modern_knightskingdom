// What stands on a piece that goes: it comes down to rest on what is below, whichever way the piece goes, and nothing else moves.
import { beforeEach, describe, expect, it } from 'vitest';
import { BUILDABLE_BY_ID, heightOf, MAX_LAND_TIER } from './data/buildables';
import { game, begin } from '@/testing/session';
import { useGameStore } from './store/gameStore';
import { buildUndo } from './store/storeCounters';
import type { PlacedBuilding } from './types';

const [WALL, LOW, TOWER, BARREL] = ['mc006', 'mc005', 'mc003', 'barrel'].map(heightOf);
const at = (id: string, type: string, x: number, z: number, y = 0, more: Partial<PlacedBuilding> = {}): PlacedBuilding =>
  ({ id, type, x, z, y, rot: 0, built: 1, world: null, ...more });
const heights = () => Object.fromEntries(game().buildings.map((b) => [b.id, +(b.y ?? 0).toFixed(3)]));
const of = (n: number) => +n.toFixed(3);
const stand = (...buildings: PlacedBuilding[]) => useGameStore.setState({ buildings });

beforeEach(() => begin({ nodes: [], landTier: MAX_LAND_TIER, unlocks: ['mining', 'smithing', 'building2'] }));

describe('what stood on a piece that goes', () => {
  /** a wall, a wall on it, and a barrel on that */
  const pile = () => stand(at('wall', 'mc006', 0, 10), at('upper', 'mc006', 0, 10, WALL), at('barrel', 'barrel', 2, 10, 2 * WALL));
  const cameDown = { upper: 0, barrel: of(WALL) };

  it.each<[string, () => void]>([
    ['pulled down', () => game().removeBuilding('wall')],
    ['undone', () => { buildUndo.placeHistory = [['wall']]; game().undoLast(); }],
    ['smashed', () => game().damageBuilding('wall', 1e6)],
    ['razed by a lost raid', () => game().wreckPieces([], ['wall'])],
  ])('comes down with all that stood on it: %s', (_how, go) => {
    pile();
    go();
    expect(heights()).toEqual(cameDown);
  });

  it('is told of', () => {
    pile();
    game().removeBuilding('wall');
    expect(game().notifications.at(-1)!.text).toBe('You removed the Castle Wall (Plain). You got half its materials back. What stood on top has come down.');
    game().removeBuilding('barrel');
    expect(game().notifications.at(-1)!.text).not.toContain('come down');
  });

  it('comes to rest on the tallest thing that is still under it, whatever that is', () => {
    // a wall laid on a tower, reaching over a low wall and a workbench
    stand(at('tower', 'mc003', -2, 10), at('low', 'mc005', 5, 10), at('bench', 'workbench', 1, 10), at('upper', 'mc006', 0, 10, TOWER));
    game().removeBuilding('tower');
    expect(heights()).toEqual({ low: 0, bench: 0, upper: of(LOW) });
    game().removeBuilding('low');
    expect(heights()).toEqual({ bench: 0, upper: of(heightOf('workbench')) });
    game().removeBuilding('bench');
    expect(heights()).toEqual({ upper: 0 });
  });

  it('stays where it is as long as something else holds it, and so does what hangs from before', () => {
    const others = [at('beside', 'mc003', 2, 10), at('upper', 'mc006', 0, 10, TOWER), at('on it', 'barrel', 0, 10, TOWER + WALL), at('hanging', 'mc006', 0, 10, 30)];
    stand(at('tower', 'mc003', -2, 10), ...others);
    game().removeBuilding('tower');
    expect(game().buildings).toEqual(others);
    for (const [i, b] of game().buildings.entries()) expect(b, b.id).toBe(others[i]);
  });

  it('comes down through a wall that it only crosses, though it stood up on that in an old save', () => {
    stand(at('wall', 'mc006', 0, 10), at('across', 'mc006', 3, 10, WALL, { rot: 1 }), at('on it', 'barrel', 3, 7, 2 * WALL), at('other', 'mc006', 0, 18));
    game().removeBuilding('wall');
    expect(heights()).toEqual({ across: 0, 'on it': of(WALL), other: 0 });
  });

  it('is held by a ruin and by a site as by a finished piece', () => {
    pile();
    game().damageBuilding('wall', 1e6, undefined, true);
    expect(game().buildings[0]).toMatchObject({ ruin: true, built: 0 });
    expect(heights()).toEqual({ wall: 0, upper: of(WALL), barrel: of(2 * WALL) });
    game().removeBuilding('wall');
    expect(heights()).toEqual(cameDown);
  });

  it('comes down to the level of a claimed plot, and nothing moves in another world', () => {
    const there = { world: 'template-02' };
    useGameStore.setState({ claimedWorlds: { 'template-02': { x: 0, z: 0, groundY: 21 } } as never });
    stand(at('lower', 'barrel', 0, 0, 21, there), at('barrel', 'barrel', 0.2, 0, 21 + BARREL, there), at('home', 'barrel', 0, 0, 21 + BARREL));
    game().removeBuilding('lower');
    expect(heights()).toEqual({ barrel: 21, home: of(21 + BARREL) });
  });
});

describe('a piece that is moved from under others', () => {
  const pile = () => stand(at('other', 'barrel', 9, 10), at('wall', 'mc006', 0, 10), at('upper', 'mc006', 0, 10, WALL), at('barrel', 'barrel', 2, 10, 2 * WALL));

  it('leaves them on the ground when it is set down elsewhere', () => {
    pile();
    game().pickupBuilding('wall');
    expect(heights()).toEqual({ other: 0, upper: 0, barrel: of(WALL) });
    expect(game().finishMove(0, -10, 0)).toBe(true);
    expect(heights()).toEqual({ other: 0, upper: 0, barrel: of(WALL), wall: 0 });
    // ...and what has once come down does not go up again with the next move
    game().pickupBuilding('other');
    game().cancelMove();
    expect(heights()).toEqual({ upper: 0, barrel: of(WALL), wall: 0, other: 0 });
  });

  it('put back, has them all on it again as they were, and a save taken meanwhile too', () => {
    pile();
    const before = heights(), byId = (all: PlacedBuilding[]) => [...all].sort((a, b) => a.id.localeCompare(b.id)), were = byId(game().buildings);
    game().pickupBuilding('wall');
    expect(byId(game().toSave().buildings)).toEqual(were);
    game().cancelMove();
    expect(heights()).toEqual(before);
    expect(byId(game().buildings)).toEqual(were);
  });
});

it('the pieces of this page can be put on one another', () => {
  for (const type of ['mc006', 'mc005', 'mc003', 'barrel']) expect(BUILDABLE_BY_ID[type].stackable, type).toBe(true);
});
