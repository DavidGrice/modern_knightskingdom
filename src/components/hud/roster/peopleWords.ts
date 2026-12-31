// What the roster says of somebody: what they are about, how content they are, what they have learned.
import { attrsOf, ATTRS, carryCapacityOf, tradeLevelOf } from '@/game/data/attributes';
import { DEFENDER_ORDERS } from '@/game/data/defenderOrders';
import { goodName } from '@/game/data/items';
import { levelFromXp, xpForLevel } from '@/game/data/ranks';
import { tripDone, wellKept, type Lord } from '@/game/data/trips';
import { JOB_BY_ID, JOBS } from '@/game/data/villagers';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { contentmentOf, courageOf, type Realm } from '@/game/contentment';
import { orderFor } from '@/game/defenders';
import { isFed } from '@/game/supper';
import type { PlacedBuilding, Villager, VillagerJob } from '@/game/types';
import { aboutNow } from '@/game/workSignal';
import { nameOfPlace } from '@/game/garrisons';
import type { MarkName } from '@/lib/marks';
import { percent } from '@/lib/math';
import { inSentence, listed } from '@/lib/words';

export const TRADE_MARKS: Readonly<Record<VillagerJob, MarkName>> = {
  idle: 'people', lumberjack: 'axe', miner: 'pick', farmer: 'wheat', herbalist: 'herb', fisherman: 'rod', merchant: 'coin', builder: 'hammer', defender: 'shield',
};
export const tradeName = (job: VillagerJob): string => (job === 'idle' ? 'No trade' : JOB_BY_ID[job].label);

/** What they are about just now; `left`: what is left of their trip (villagerProgress). */
export function workOf(v: Villager, lord: Lord, left: number | undefined): string {
  if (v.job === 'idle') return 'Has no trade yet.';
  if (v.garrison) return `Keeps watch at ${nameOfPlace(v.garrison)}.`;
  if (v.job === 'defender') return `Keeps watch by ${v.shift ?? 'night'}, with the order "${DEFENDER_ORDERS.find(({ id }) => id === orderFor(v.id))!.label}".`;
  if (v.job === 'builder') return 'Raises what waits to be built.';
  // (while the AI has them at work they carry a real load, and the tick's own trip, which the percentage is of, waits)
  const about = aboutNow(v.id) ?? `${percent(tripDone(v, lord, left))} of the way`;
  return `Brings home ${goodName(JOB_BY_ID[v.job].produces, 2)}: ${about}.`;
}

/** What makes somebody content, what that does for their work, and what they would like. */
export function contentWords(who: Villager, realm: Realm): string[] {
  const is = contentmentOf(who, realm);
  if (!is) return [];
  // (whoever has no trade has nothing to be faster at)
  const faster = who.job === 'idle' ? '' : who.job === 'defender' ? `: strikes ${percent(courageOf(who, realm) - 1)} harder for it` : `: works ${percent(1 - wellKept(who, realm))} faster for it`;
  return [is.has.length > 0 && `Content with ${listed(is.has)}${faster}.`, is.lacks.length > 0 && `Would like ${listed(is.lacks)}.`].filter((words): words is string => !!words);
}

/** How they are and where they live, beside what they are about. */
export function lifeWords(v: Villager, buildings: PlacedBuilding[]): string[] {
  const learned = JOBS.flatMap(({ id }) => { const level = tradeLevelOf(v, id); return level ? [`${tradeName(id)} ${level}`] : []; });
  return [
    v.world && `Lives in ${inSentence(WORLD_DESTINATION_BY_ID[v.world]?.name ?? 'a settlement')}.`,
    isFed(v) && 'Is well fed.',
    `Carries ${carryCapacityOf(v, v.job, buildings)} at a time.`,
    learned.length > 0 && `Has learned: ${listed(learned)}.`,
  ].filter((words): words is string => !!words);
}

/** What they were born with, each of 10. */
export const natureOf = (v: Villager) => { const has = attrsOf(v.id); return ATTRS.map(({ id, label, blurb }) => ({ id, name: label, words: blurb, much: has[id] })); };

/** How far somebody who fights is on the way to the next level. */
export function risesBy(xp = 0): { level: number; have: number; need: number } {
  const level = levelFromXp(xp), from = xpForLevel(level);
  return { level, have: xp - from, need: Math.max(1, xpForLevel(level + 1) - from) };
}
