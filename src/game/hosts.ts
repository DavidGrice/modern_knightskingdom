// A host: so many foes who have to be beaten, and who come a few at a time to where they are fought. The siege of the Rival Castle
// (castleSiege.ts) and the last battle (lastBattle.ts) have one each. Whoever is down, runs or is led away is beaten, and only those
// count who were sent here: a robber who is there by chance does not.
import type { EnemyKind } from './data/enemies';
import { useEnemyStore } from './combat';
import { sendPlotRaider } from './plotRaiders';
import { spawnDue } from './waveDefense';
import { pick } from '@/lib/rng';
import type { Side } from './war';

export interface Host { toBeat: number; sent: Set<number>; timer: { spawnTimer: number } }
export const host = (toBeat: number): Host => ({ toBeat, sent: new Set(), timer: { spawnTimer: 1.5 } });

/** whom each house sends: most of them of the first kind */
export const MEN_OF = {
  leo: ['royal', 'royal', 'royal', 'mountedRaider'],
  cedric: ['bandit', 'bandit', 'shieldedElite', 'mountedRaider'],
} as const satisfies Record<'leo' | 'cedric', readonly EnemyKind[]>;
/** who stands against the player's side: the other house, or both of them */
export const foesOf = (side: Side): readonly ('leo' | 'cedric')[] => (side === 'own' ? ['cedric', 'leo'] : side === 'leo' ? ['cedric'] : ['leo']);

/** whether one who was sent, or came to fight there, still has to be beaten */
export const stillFights = (id: number): boolean => useEnemyStore.getState().enemies.some((e) => e.id === id && e.mob.state !== 'dying' && !e.mob.fleeing);
const upright = (h: Host): number => [...h.sent].filter(stillFights).length;
export const beaten = (h: Host): number => Math.min(h.toBeat, h.sent.size - upright(h));

/** One frame of it: the next of them comes, if there is room for them, to the spot `at`. */
export function tickHost(h: Host, dt: number, world: string, at: { x: number; z: number }, kinds: readonly EnemyKind[], { live, every }: { live: number; every: number }): void {
  if (h.sent.size >= h.toBeat || !spawnDue(h.timer, dt, upright(h), live, every)) return;
  if (sendPlotRaider(pick(kinds), world, at)) h.sent.add(useEnemyStore.getState().enemies.at(-1)!.id);
  else h.timer.spawnTimer = 0;
}
/** they are gone, with the fight */
export function sendAway(ids: Iterable<number>): void {
  const { remove } = useEnemyStore.getState();
  for (const id of ids) remove(id);
}
