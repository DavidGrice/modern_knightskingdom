// The mosaic of a knight from before there were mosaics. He had bought his talents with points, one a level. Here his plates
// are laid for him so that every talent he had learned is awake on his shield.
import { TALENT_BY_ID } from '../data/skillTree';
import type { SkillId } from '../types';
import { FRESH_MOSAIC, levelsOf, lyingOn, mended, platesOf, type Laid, type Levels, type Mosaic } from './mosaic';
import { anneal, layForMe } from './laying';
import { PICTURE_STONES, pouredFrom, type PictureId } from './pictures';
import { SKILL_IDS } from './plates';
import { FIELD, countsOn, talentsOf } from './read';
import { SHIELDS } from './shields';
import { STONES_PER_LEVEL, stonesLaid } from './stones';

/** With so many levels in all, the king's great shield is his. */
export const GREAT_SHIELD_LEVELS = 45;
/** With so many levels his stones would have filled a first picture, and a second. He gets them finished, for the emblems, and
 *  the stones that he lacked in one color or another are given to him with them: he owes none. */
const FINISHED: readonly { picture: PictureId; levels: number }[] = [{ picture: 'lion', levels: 40 }, { picture: 'keep', levels: 70 }];
/** one search is mostly enough, a master's shield sometimes takes a second or a third */
const STEPS = 20_000, SEARCHES = 6;

const WHOLE = pouredFrom(new Set(Array.from({ length: PICTURE_STONES }, (_, place) => place)));

/** Lays an old knight's shield. A talent for which no room is found, hard as it looks, stays awake all the same (`old`). */
export function ofOldKnight(levels: Levels, learned: readonly string[]): Mosaic {
  const all = SKILL_IDS.reduce((sum, skill) => sum + levels[skill], 0), great = all >= GREAT_SHIELD_LEVELS;
  const bare: Mosaic = {
    ...FRESH_MOSAIC,
    shield: great ? 'great' : 'knight',
    made: great ? ['great'] : [],
    poured: Object.fromEntries(FINISHED.filter((it) => all >= it.levels).map(({ picture }) => [picture, WHOLE])),
  };
  const lacking = SKILL_IDS.map((skill) => [skill, stonesLaid(bare, skill) - levels[skill] * STONES_PER_LEVEL] as const);
  const start: Mosaic = { ...bare, extra: Object.fromEntries(lacking.filter(([, many]) => many > 0)) };
  const missing = (m: Mosaic) => {
    const awake = talentsOf(m, levels);
    return learned.filter((id) => !awake.includes(id));
  };
  // how strong each skill's field must be for what he had learned
  const need = SKILL_IDS.map((skill) => Math.max(0, ...FIELD.filter((_, i) => learned.includes(`${skill}${i + 1}`))));
  const lacks = (laid: Laid) => countsOn(start.shield, laid).reduce((sum, counts, i) => sum - Math.max(0, need[i] - counts), 0);
  const quick = layForMe(start, levels);
  let m = quick;
  for (let seed = 1; seed <= SEARCHES && missing(m).length; seed++) {
    const laid = anneal(SHIELDS[start.shield], platesOf(start, levels), lyingOn(quick, levels), lacks, { steps: STEPS, seed, enough: 0 });
    const next = layForMe({ ...start, laid: { [start.shield]: laid } }, levels);
    if (missing(next).length < missing(m).length) m = next;
  }
  return { ...m, old: missing(m).filter((id) => TALENT_BY_ID[id]) };
}

/** The mosaic that a save holds; or, if it is from before there was one, the one that its talents make, and so too if what is
 *  in its place is none. */
export function mosaicIn({ xp, skillTree, mosaic }: { xp?: Partial<Record<SkillId, number>>; skillTree?: unknown; mosaic?: unknown }): Mosaic {
  const laid = (mosaic as Partial<Mosaic> | null | undefined)?.laid;
  if (laid && typeof laid === 'object') return mended(mosaic);
  return ofOldKnight(levelsOf(xp ?? {}), Array.isArray(skillTree) ? skillTree.filter((id): id is string => typeof id === 'string') : []);
}
