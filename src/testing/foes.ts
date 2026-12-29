// Foes for a test.
import { useEnemyStore, type EnemyData, type EnemyKind } from '@/game/combat';

/** Somebody who stands at (x, z) in `world` (null: at home) and does nothing by himself. */
export function foe(x: number, z: number, kind: EnemyKind = 'bandit', world: string | null = null): EnemyData {
  useEnemyStore.getState().spawn(kind, x, z, false, undefined, false, false, 1, false, world);
  return useEnemyStore.getState().enemies.at(-1)!;
}
