// The settlements that the player has founded, and the guards whom they have sent there: whose each is just now, and who guards it.
// What a day brings one while the player is elsewhere is garrisonDays.ts's; what the player does about it, settlementRaid.ts's.
import { inSentence } from '@/lib/words';
import { phaseOf } from './data/phases';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import type { Settlement, Villager } from './types';

/** no more guards than this keep watch in a settlement, by the phase it is in */
export const garrisonMost = (world: string, s: Pick<Settlement, 'growthTier'> | undefined): number => phaseOf(world, s?.growthTier).guards;
/** a settlement that raiders lie around is theirs after so many days */
export const holdsFor = (world: string, s: Pick<Settlement, 'growthTier'>): number => phaseOf(world, s.growthTier).holds;

export const nameOfPlace = (world: string): string => inSentence(WORLD_DESTINATION_BY_ID[world]?.name ?? 'the settlement');
/** who keeps watch in a settlement */
export const garrisonOf = (villagers: readonly Villager[], world: string): Villager[] => villagers.filter((v) => v.job === 'defender' && v.garrison === world);
export const isWounded = (v: Pick<Villager, 'hurtUntil'>, day: number): boolean => (v.hurtUntil ?? 0) > day;
/** whether a settlement does what it is there for: it is founded, nobody lies around it and nobody has taken it */
export const isFree = (s: Settlement | undefined): boolean => !!s && !s.siege && !s.lost;

/** A settlement that is the player's own again: it goes on paying from where it was when the raiders came. */
export function freed(s: Settlement, day: number, now: number): Settlement {
  const { siege, lost, ...rest } = s, since = (siege ?? lost)?.at ?? now;
  return { ...rest, raidedOn: day, lastCollectedAt: s.lastCollectedAt + Math.max(0, now - since) };
}
