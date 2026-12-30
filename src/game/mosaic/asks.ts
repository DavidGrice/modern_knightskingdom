// What an errand can ask of the great hall (data/quests/hall.ts), and what it can give for it. How far one is with such an
// errand is never counted: it is read off the mosaic and the levels at every change, so it can also go back, and somebody who
// takes it up may have done it long ago.
import { counted, inSentence } from '@/lib/words';
import type { SkillId } from '../types';
import type { ActiveSideQuest } from '../types/save';
import { sideQuestsOf } from '../data/quests/resolve';
import { SKILLS } from '../data/ranks';
import { isDueByLevels, theThing, type Thing } from './makings';
import { closedOn, has, levelsOf, type Levels, type Mosaic } from './mosaic';
import { plateOf } from './plates';
import { readWorn } from './read';
import { partOf } from './stones';

export type AskId = 'fishingField' | 'keepGate' | 'clasps' | 'patterns';

export const ASKS: Readonly<Record<AskId, (m: Mosaic, levels: Levels) => number>> = {
  /** what the strongest fishing field counts on the shield one wears */
  fishingField: (m, levels) => readWorn(m, levels).fields.fishing.counts,
  /** the stones that lie in the gate of the Keep on the Hill */
  keepGate: (m) => partOf(m, 'keep', 'smithing')[0],
  /** the clasps closed on the floor that lies in the hall */
  clasps: (m, levels) => closedOn(m.floor, levels).length,
  /** the patterns on the shield one wears */
  patterns: (m, levels) => readWorn(m, levels).patterns.length,
};

interface Asked { mosaic: Mosaic; xp: Readonly<Record<SkillId, number>>; sideQuest: ActiveSideQuest | null }

/** A change to the store, and with it how far one is with an errand that asks something of the hall. */
export function withAsked<T extends Partial<Asked>>(s: Asked, patch: T): T {
  if (!patch.mosaic && !patch.xp && !patch.sideQuest) return patch;
  const errand = patch.sideQuest === undefined ? s.sideQuest : patch.sideQuest;
  const def = errand && sideQuestsOf(errand.npcId).find(({ id }) => id === errand.questId);
  if (def?.kind !== 'hall') return patch;
  const have = Math.min(def.need, ASKS[def.target](patch.mosaic ?? s.mosaic, levelsOf(patch.xp ?? s.xp)));
  return have === errand!.have ? patch : { ...patch, sideQuest: { ...errand!, have } };
}

/** what an errand gives for the hall */
export interface HallGift {
  /** a plate that no level gives (plates.ts) */
  plate?: 'hook' | 'ribbon';
  /** the plan of a thing */
  plan?: Thing;
  /** loose stones beyond those of the levels */
  stones?: Partial<Record<SkillId, number>>;
}

/** What of it is new to somebody: not a plate they were given on an earlier way through the game, nor a plan that their levels
 *  have brought, or of a thing they have made. */
export function newOf({ plate, plan, stones }: HallGift, m: Mosaic, levels: Levels): HallGift {
  return {
    ...(plate && !m.won.includes(plate) && { plate }),
    ...(plan && !has(m, plan) && !isDueByLevels(levels, plan) && { plan }),
    ...(stones && { stones }),
  };
}

/** The mosaic with what an errand gave. (A plan is kept by the errand itself, as one that is done: makings.ts.) */
export function withGift(m: Mosaic, { plate, stones = {} }: HallGift): Mosaic {
  const extra = { ...m.extra };
  for (const [skill, many] of Object.entries(stones) as [SkillId, number][]) extra[skill] = (extra[skill] ?? 0) + many;
  return { ...m, extra, won: plate && !m.won.includes(plate) ? [...m.won, plate] : m.won };
}

/** what it gives, as things within a sentence: "the anglers' hook for your shield", "the plan of the builder's shield",
 *  "40 loose stones for smithing" */
export function giftsNamed({ plate, plan, stones = {} }: HallGift): string[] {
  return [
    ...(plate ? [`${inSentence(plateOf(`won.${plate}`)!.name)} for your shield`] : []),
    ...(plan ? [`the plan of ${theThing(plan)}`] : []),
    ...SKILLS.filter(({ id }) => stones[id]).map(({ id, name }) => `${counted(stones[id]!, 'loose stone')} for ${name.toLowerCase()}`),
  ];
}
