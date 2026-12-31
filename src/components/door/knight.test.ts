import { describe, expect, it } from 'vitest';
import type { SaveGame } from '@/game/types';
import { standard } from '@/game/crafting/designs';
import { SATCHEL } from '@/game/crafting/pieces';
import { knightOf, RAISED } from './knight';

const LOOK = { name: 'Rowan', headDonor: 'x', bodyDonor: 'y', armColor: 1, handColor: 2, legColor: 3, hipColor: 4 };
const withThe = (inventory: SaveGame['inventory']) => knightOf({ character: LOOK, inventory });

describe('the knight of a saved game', () => {
  it('stands at the door as they are, with what they own', () => {
    expect(withThe({})).toEqual({ look: LOOK, weapon: 'fists', design: null, shield: false, helmet: null, plate: null });
    expect(withThe({ sword: 1, shield: 1, helmet: 1, chestplate: 1 })).toEqual({
      look: LOOK, weapon: 'sword', design: standard('sword', 'base'), shield: true, shieldMetal: 'iron', helmet: standard('helmet', 'base'), plate: standard('chestplate', 'base'),
    });
    // (what one has given away is still listed, as none)
    expect(withThe({ sword: 0, shield: 0, helmet: 0 })).toMatchObject({ weapon: 'fists', shield: false, helmet: null });
  });

  it('shows the most knightly weapon they have, in the best make of it', () => {
    expect(withThe({ spear: 1 }).weapon).toBe('spear');
    expect(withThe({ spear: 1, halberd: 1 }).weapon).toBe('halberd');
    expect(withThe({ spear: 1, halberd: 1, sword: 1 }).weapon).toBe('sword');
    expect(withThe({ sword: 1, sword_crested: 1, halberd_legendary: 1 })).toMatchObject({ weapon: 'sword', design: standard('sword', 'crested') });
  });

  it('holds the very one they fight with, of whatever it is made', () => {
    const made = { ...standard('sword', 'base'), metal: 'gold', grip: 'oak' } as const;
    const pieces = [{ ...made, id: 'm1', condition: 40, at: SATCHEL }, { ...standard('sword', 'base'), id: 'm2', condition: 0, at: SATCHEL }];
    expect(knightOf({ character: LOOK, inventory: { sword: 2 }, pieces }).design).toMatchObject(made);
  });

  it('holds a plain one if the save says what no smith can make, so that the door opens all the same', () => {
    const piece = { ...standard('sword', 'base'), id: 'm1', condition: 40, at: SATCHEL };
    for (const broken of [{ element: 'water' }, { jewels: [{ stone: 'glass', cut: 'clear' }] }, { metal: 'tin' }]) {
      const pieces = [{ ...piece, ...broken }] as unknown as SaveGame['pieces'];
      expect(knightOf({ character: LOOK, inventory: { sword: 1 }, pieces }).design).toEqual(standard('sword', 'base'));
    }
  });

  it('holds each of them up in a way of its own', () => {
    for (const weapon of ['sword', 'halberd', 'spear'] as const) expect(RAISED[weapon]?.rightarm, weapon).toBeDefined();
  });
});
