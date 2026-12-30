// Loose stones: each level of a skill gives some in its color, and they fill the pictures.
import type { SkillId } from '../types';
import type { Levels, Mosaic } from './mosaic';
import { PICTURES, PICTURE_IDS, PICTURE_SIZE, placesFor, pouredFrom, pouredIn, type PictureId } from './pictures';
import { SKILL_IDS } from './plates';

export const STONES_PER_LEVEL = 10;

/** how many stones of a skill lie in the pictures */
export const stonesLaid = (m: Mosaic, skill: SkillId): number => PICTURE_IDS.reduce((sum, id) => {
  const laid = pouredIn(m.poured[id]);
  return laid.size ? sum + placesFor(PICTURES[id], skill).filter((place) => laid.has(place)).length : sum;
}, 0);

/** how many loose stones of a skill one has left */
export const stonesLeft = (m: Mosaic, levels: Levels, skill: SkillId): number => (
  Math.max(0, levels[skill] * STONES_PER_LEVEL + (m.extra[skill] ?? 0) - stonesLaid(m, skill))
);

/** the places that all the pictures together have for a skill */
const PLACES = Object.fromEntries(SKILL_IDS.map((skill) => [skill, PICTURE_IDS.reduce((sum, id) => sum + placesFor(PICTURES[id], skill).length, 0)])) as Record<SkillId, number>;

/** whether the stones of a skill's next level have a place in any picture, for in the end all of its places are taken */
export const hasPlaceForMore = (m: Mosaic, level: number, skill: SkillId): boolean => level * STONES_PER_LEVEL + (m.extra[skill] ?? 0) < PLACES[skill];

/** how much of a part of a picture is laid: `[laid, of]` */
export function partOf(m: Mosaic, id: PictureId, skill: SkillId): [laid: number, of: number] {
  const laid = pouredIn(m.poured[id]), places = placesFor(PICTURES[id], skill);
  return [places.filter((place) => laid.has(place)).length, places.length];
}

/** whether a part of a picture is laid to its last stone */
export function isLaid(m: Mosaic, id: PictureId, skill: SkillId): boolean {
  const [laid, of] = partOf(m, id, skill);
  return of > 0 && laid === of;
}

/** The places that a pour into a part of a picture would fill, as far as the stones reach: those nearest to `from` (a place
 *  of the picture; the middle one of those still open if nobody points anywhere), raggedly, as stones roll. */
export function pourable(m: Mosaic, levels: Levels, id: PictureId, skill: SkillId, from?: number): number[] {
  const laid = pouredIn(m.poured[id]), open = placesFor(PICTURES[id], skill).filter((place) => !laid.has(place));
  const to = from ?? open[open.length >> 1];
  const far = (place: number) => (
    Math.hypot(place % PICTURE_SIZE - to % PICTURE_SIZE, Math.floor(place / PICTURE_SIZE) - Math.floor(to / PICTURE_SIZE)) + ((place * 0.618034) % 1) * 0.9
  );
  return open.sort((a, b) => far(a) - far(b)).slice(0, stonesLeft(m, levels, skill));
}

/** Lays the stones of a skill into a part of a picture (`pourable`), at most `many` of them. */
export function pour(m: Mosaic, levels: Levels, id: PictureId, skill: SkillId, from?: number, many = Infinity): Mosaic {
  const places = pourable(m, levels, id, skill, from).slice(0, many);
  if (!places.length) return m;
  return { ...m, poured: { ...m.poured, [id]: pouredFrom(new Set([...pouredIn(m.poured[id]), ...places])) } };
}
