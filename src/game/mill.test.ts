// What the windmill at home does.
import { afterEach, describe, expect, it } from 'vitest';
import { RECIPES } from './data/recipes';
import { sailsPace, yieldOf } from './mill';
import { useGameStore } from './store/gameStore';
import type { PlacedBuilding } from './types';

const MILL: PlacedBuilding = { id: 'w1', type: 'windmill', x: 0, z: 0, rot: 0, built: 1 };
const recipe = (id: string) => RECIPES.find((r) => r.id === id)!;
const st = () => useGameStore.getState();
const before = { inventory: st().inventory, attrSpent: st().attrSpent };
afterEach(() => useGameStore.setState({ buildings: [], ...before }));

describe('the windmill', () => {
  it('gives one loaf more to a baking, once it stands finished at home, and nothing to any other dish', () => {
    const loaves = (...buildings: PlacedBuilding[]) => yieldOf(recipe('bread'), buildings);
    expect([loaves(), loaves(MILL), loaves({ ...MILL, built: 0.9 }), loaves({ ...MILL, world: 'template-04' }), loaves(MILL, { ...MILL, id: 'w2' })]).toEqual([1, 2, 1, 1, 2]);
    expect(yieldOf(recipe('blossom_tart'), [MILL])).toBe(1);
  });

  it('does so for whoever bakes, also many at a time', () => {
    useGameStore.setState({ buildings: [MILL], inventory: { wheat: 7 }, attrSpent: {} });
    expect(st().craft('bread', 3)).toBe(true);
    expect([st().inventory.bread, st().inventory.wheat]).toEqual([6, 1]);
  });

  it('has sails that never stand still, and race in a storm', () => {
    const [fine, rain, storm] = [0, 0.4, 1].map(sailsPace);
    expect(fine).toBeGreaterThan(0.3);
    expect(rain).toBeGreaterThan(fine);
    expect(storm).toBeGreaterThan(5 * fine);
    expect(storm).toBeLessThan(Math.PI); // (four sails, so faster than that they would seem to go backwards at few frames a second)
  });
});
