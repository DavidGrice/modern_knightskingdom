// CLN-13 · the navigation grids kept in step with what stands in the way — the whole game's, not only the enemies':
// Enemies.tsx's 1 Hz tick is the one caller. Each does nothing as long as nothing solid in its world has changed.
import { useGameStore } from '@/game/store/gameStore';
import { getNavGrid, rebuildNav } from '@/game/navgrid';

export function maintainNav(): void {
  rebuildNav();
  const { destination } = useGameStore.getState();
  // (the Crypt's is made with its layout: nav/registry.ts)
  if (destination && destination !== 'dungeon') getNavGrid(destination).rebuild();
}
