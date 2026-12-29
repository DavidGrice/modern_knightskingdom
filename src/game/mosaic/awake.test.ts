import { expect, it, vi } from 'vitest';
import { xpForLevel } from '../data/ranks';
import { withAwake, type Woken } from './awake';
import { NO_GIFTS } from './gifts';
import { FRESH_MOSAIC } from './mosaic';
import * as read from './read';

const xp = { woodcutting: 0, building: 0, combat: xpForLevel(2), farming: 0, mining: 0, smithing: 0, fishing: 0 };
const s: Woken = { mosaic: FRESH_MOSAIC, xp, skillTree: [], gifts: NO_GIFTS };

it('works out the talents and gifts anew only for another mosaic or a level more', () => {
  const asked = vi.spyOn(read, 'talentsOf');
  const patches: Partial<Woken>[] = [{}, { skillTree: ['combat1'] }, { xp: { ...xp, combat: xp.combat + 1 } }, { mosaic: FRESH_MOSAIC, xp }];
  for (const patch of patches) expect(withAwake(s, patch)).toBe(patch);
  expect(asked).not.toHaveBeenCalled();
  expect(withAwake(s, { xp: { ...xp, combat: xpForLevel(3) } })).toMatchObject({ skillTree: [], gifts: { vigourPlus: 1 } });
  const laid = { ...FRESH_MOSAIC, laid: { knight: { 'combat.1': [0, 0, 0], 'combat.2': [0, 1, 0] } } } as const;
  expect(withAwake(s, { mosaic: laid })).toMatchObject({ mosaic: laid, skillTree: ['combat1'] });
  // a New Game+ on the shield that one wears already
  expect(withAwake({ ...s, mosaic: laid, skillTree: ['combat1'] }, { mosaic: laid, xp, skillTree: [] })).toMatchObject({ skillTree: ['combat1'] });
});
