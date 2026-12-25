import { describe, expect, it } from 'vitest';
import type { SaveGame } from '@/game/types';
import { knightOf, RAISED } from './knight';

const LOOK = { name: 'Rowan', headDonor: 'x', bodyDonor: 'y', armColor: 1, handColor: 2, legColor: 3, hipColor: 4 };
const withThe = (inventory: SaveGame['inventory']) => knightOf({ character: LOOK, inventory });

describe('the knight of a saved game', () => {
  it('stands at the door as they are, with what they own', () => {
    expect(withThe({})).toEqual({ look: LOOK, weapon: 'fists', tier: 'base', shield: false, helmet: false, plate: null });
    expect(withThe({ sword: 1, shield: 1, helmet: 1, chestplate: 1 })).toEqual({ look: LOOK, weapon: 'sword', tier: 'base', shield: true, helmet: true, plate: 'iron' });
    // (what one has given away is still listed, as none)
    expect(withThe({ sword: 0, shield: 0, helmet: 0 })).toMatchObject({ weapon: 'fists', shield: false, helmet: false });
  });

  it('shows the most knightly weapon they have, in the best make of it', () => {
    expect(withThe({ spear: 1 }).weapon).toBe('spear');
    expect(withThe({ spear: 1, halberd: 1 }).weapon).toBe('halberd');
    expect(withThe({ spear: 1, halberd: 1, sword: 1 }).weapon).toBe('sword');
    expect(withThe({ sword: 1, sword_crested: 1, halberd_legendary: 1 })).toMatchObject({ weapon: 'sword', tier: 'crested' });
  });

  it('holds each of them up in a way of its own', () => {
    for (const weapon of ['sword', 'halberd', 'spear'] as const) expect(RAISED[weapon]?.rightarm, weapon).toBeDefined();
  });
});
