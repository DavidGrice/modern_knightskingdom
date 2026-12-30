// What the window of the abilities says: plain sentences, made from the rules' own numbers.
import { TALENTS, TALENT_BY_ID, type TalentDef } from '@/game/data/skillTree';
import { SKILLS } from '@/game/data/ranks';
import { PATTERN_GIFTS, PICTURE_GIFTS, giftWords, type Gifts } from '@/game/mosaic/gifts';
import { isWhole, type Mosaic } from '@/game/mosaic/mosaic';
import { PICTURES, pouredIn, type PictureId } from '@/game/mosaic/pictures';
import { TALENT_LEVELS, plateOf, skillsIn, type PlateId } from '@/game/mosaic/plates';
import { FIELD, type Field, type Reading } from '@/game/mosaic/read';
import type { PatternId } from '@/game/mosaic/shields';
import { isLaid, partOf } from '@/game/mosaic/stones';
import type { SkillId } from '@/game/types';
import { counted, listed } from '@/lib/words';

export const skillName = (id: SkillId): string => SKILLS.find((skill) => skill.id === id)!.name;
export const talentsOfSkill = (id: SkillId): TalentDef[] => TALENTS.filter((talent) => talent.skill === id);

/** what something gives, where it stands beside a name and not in a sentence */
export const giftInShort = (gift: Partial<Gifts>): string => giftWords(gift).slice(0, -1);

/** what each pattern is called, and how it is laid */
export const PATTERNS: Readonly<Record<PatternId, { name: string; how: string }>> = {
  band: { name: 'Band', how: 'A row in one color, from side to side where the shield is widest' },
  pillar: { name: 'Pillar', how: 'A long column in one color, from the top to the rim' },
  cross: { name: 'Cross', how: 'A band and a pillar in the same color' },
  spear: { name: 'Spear', how: 'The long column in the middle in one color' },
  ring: { name: 'Ring', how: 'The sixteen places round the heart in one color' },
  courses: { name: 'Three courses', how: 'Three rows from side to side, each in one color' },
  border: { name: 'Border', how: 'Every place along the rim is laid' },
  seven: { name: 'All seven', how: 'Three stones or more in every color' },
};

/** a plate in words: "Mining 3: three stones, and one of them is a jewel, which counts double." */
export function plateWords(id: PlateId): string {
  const plate = plateOf(id);
  if (!plate) return '';
  if (plate.kind === 'emblem') return `${plate.name}. It joins every field that touches it.`;
  const stones = plate.turns[0], jewels = stones.filter(({ jewel }) => jewel).length, of = skillsIn(plate.of).map(skillName);
  const both = plate.kind === 'clasp' ? `, which count for ${listed(of)}` : of.length > 1 ? ` of ${listed(of)}` : '';
  const jewel = jewels ? `, ${jewels === stones.length ? '' : `${jewels} of them `}with a jewel that counts double` : '';
  return `${plate.name}: ${counted(stones.length, 'stone')}${both}${stones.length === 1 && jewels ? ', a jewel that counts double' : jewel}.`;
}

/** how a skill's field stands, and what comes next */
export function fieldWords(skill: SkillId, { counts, open, awake }: Field): string {
  const name = skillName(skill), talents = talentsOfSkill(skill);
  if (awake === 4) return `All four talents of ${name} are awake.`;
  const now = counts ? `The ${name} field counts ${counts}.` : `There is no ${name} on your shield.`;
  if (open > awake) return `${now} At ${FIELD[awake]} it wakes ${talents[awake].name}.`;
  return `${now} ${name} level ${TALENT_LEVELS[awake]} opens ${talents[awake].name}.`;
}

/** what wakes a talent, or that it is awake */
export function talentWords({ tier }: TalentDef, { open, awake }: Field): string {
  if (tier <= awake) return 'Awake';
  return tier <= open ? `At ${FIELD[tier - 1]}` : `Level ${TALENT_LEVELS[tier - 1]}`;
}

/** What a shield says now and did not say before: what has woken and what has fallen asleep. Empty if nothing has. */
export function changeWords(before: { talents: readonly string[]; reading: Reading }, now: { talents: readonly string[]; reading: Reading }): { better: boolean; words: string } {
  const without = <T>(all: readonly T[], those: readonly T[]) => all.filter((it) => !those.includes(it));
  const named = (ids: readonly string[]) => (ids.length > 4 ? `${ids.length} talents` : listed(ids.map((id) => TALENT_BY_ID[id].name)));
  const woke = without(now.talents, before.talents), slept = without(before.talents, now.talents);
  const laid = without(now.reading.patterns, before.reading.patterns), lost = without(before.reading.patterns, now.reading.patterns);
  const words = [
    ...(woke.length > 2 ? [`${named(woke)} are awake.`] : woke.map((id) => `${TALENT_BY_ID[id].name} is awake: ${TALENT_BY_ID[id].desc}`)),
    ...laid.map((id) => `${PATTERNS[id].name}! ${giftWords(PATTERN_GIFTS[id])}`),
    ...(slept.length ? [`${named(slept)} ${slept.length > 1 ? 'fall' : 'falls'} asleep.`] : []),
    ...lost.map((id) => `${PATTERNS[id].name} is gone.`),
  ];
  return { better: woke.length + laid.length > 0, words: words.join(' ') };
}

/** a part of a picture as it stands in a sentence: "the mane", "roofs and flags" */
export const partName = (id: PictureId, skill: SkillId): string => {
  const name = PICTURES[id].parts[skill]!;
  return `${name[0].toLowerCase()}${name.slice(1)}`;
};
export const partsOf = (id: PictureId): SkillId[] => Object.keys(PICTURES[id].parts) as SkillId[];

/** what has come of pouring stones into a picture: how many lie now, or which parts have their last stone and what they give */
export function pouredWords(id: PictureId, was: Mosaic, now: Mosaic): string {
  const { name } = PICTURES[id], done = partsOf(id).filter((skill) => isLaid(now, id, skill) && !isLaid(was, id, skill));
  const more = pouredIn(now.poured[id]).size - pouredIn(was.poured[id]).size, into = partsOf(id).filter((skill) => partOf(now, id, skill)[0] > partOf(was, id, skill)[0]);
  const whole = isWhole(now, id) ? `${name} is whole! ${giftWords(PICTURE_GIFTS[id].whole)} Its emblem waits in your hand for your shield.` : '';
  if (done.length) {
    const gifts = done.length < 3 ? done.map((skill) => giftWords(PICTURE_GIFTS[id].parts[skill]!)) : [];
    return [`That was the last stone for ${listed(done.map((skill) => partName(id, skill)))}.`, ...gifts, whole].filter(Boolean).join(' ');
  }
  if (into.length > 1) return `${counted(more, 'stone')} poured. ${pouredIn(now.poured[id]).size} of ${PICTURES[id].places.length} lie now.`;
  const [laid, of] = partOf(now, id, into[0]);
  return `${counted(more, 'stone')} for ${partName(id, into[0])}. ${of - laid} to go.`;
}

export const gaveWay = (many: number): string => (many ? `${many > 1 ? `${many} plates gave way and are` : 'A plate gave way and is'} back in your hand.` : '');
