// What the mosaic says is kept beside it in the store, for everything that reads it many times a second: the talents that are
// awake (`skillTree`) and what shields, patterns and floors give (`gifts`). The store's own door calls this at every change, so
// that neither can fall out of step with the plates or with the levels, whoever changed them.
import type { SkillId } from '../types';
import { giftsOf, type Gifts } from './gifts';
import { levelsOf, type Mosaic } from './mosaic';
import { SKILL_IDS } from './plates';
import { talentsOf } from './read';

export interface Woken {
  mosaic: Mosaic;
  xp: Record<SkillId, number>;
  skillTree: string[];
  gifts: Gifts;
}

/** A change to the store, and with it what it wakes or sends to sleep. Most changes touch neither the mosaic nor a level, and
 *  are handed back as they are. (Experience comes many times a minute, a level seldom.) */
export function withAwake<T extends Partial<Woken>>(s: Woken, patch: T): T {
  if (!patch.mosaic && !patch.xp) return patch;
  const mosaic = patch.mosaic ?? s.mosaic, levels = levelsOf(patch.xp ?? s.xp);
  if (mosaic === s.mosaic && !patch.skillTree) { // (a new game begins with none, on the same shield too: New Game+)
    const before = levelsOf(s.xp);
    if (SKILL_IDS.every((skill) => levels[skill] === before[skill])) return patch;
  }
  return { ...patch, skillTree: talentsOf(mosaic, levels), gifts: giftsOf(mosaic, levels) };
}
