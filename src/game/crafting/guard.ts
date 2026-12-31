// What armor does for whoever has it on: how much of every blow it takes, by what it is and by which drawing, and what its metal does
// besides (materials.ts). A suit is worth as much as its parts together. The words for all of it: words.ts.
import { CHESTPLATE_BY_TIER, HELMET_REDUCTION, TIER_BY_PLAN } from '../data/armor';
import type { ArmourKind, Making } from './designs';
import { GUARDS, OF_METAL, type Guard } from './materials';

/** how much of a whole suit each part of it is */
const SHARE: Readonly<Record<ArmourKind, number>> = { shield: 0.25, helmet: 0.25, chestplate: 0.5 };

export type Worn = Pick<Making, 'plan' | 'metal'> & { kind: ArmourKind };

/** The share of every blow that it takes from the player while they only wear it. (A shield is held up for that.) */
export const softens = ({ kind, plan }: Omit<Worn, 'metal'>): number => (
  kind === 'helmet' ? HELMET_REDUCTION : kind === 'chestplate' ? CHESTPLATE_BY_TIER[TIER_BY_PLAN[plan]].reduction : 0
);

/** what the metals of all that somebody has on do for them */
export function guardOf(suit: readonly (Worn | null)[]): Guard {
  const guard: Guard = { blows: 0, shots: 0, spells: 0, dead: 0, effort: 0 };
  for (const it of suit) if (it) for (const what of GUARDS) guard[what] += (OF_METAL[it.metal].worn.guard[what] ?? 0) * SHARE[it.kind];
  return guard;
}

/** what comes at somebody: how, and whether whoever sent it is dead already */
export interface Strike { by: 'blows' | 'shots' | 'spells' | null; dead?: boolean }

/** how much of the harm comes through what they have on */
export const through = (guard: Guard, { by, dead }: Strike): number => (1 - (by ? guard[by] : 0)) * (1 - (dead ? guard.dead : 0));
