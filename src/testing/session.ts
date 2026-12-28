// A game for a test, as one begins.
import type { CharacterConfig } from '@/game/types';
import { useGameStore, type GameState } from '@/game/store/gameStore';

export const HERO: CharacterConfig = { name: 'Rowan', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };

export const game = () => useGameStore.getState();

/** Begins a new game with nothing left of the one before it, and changes so much of it. */
export function begin(changes: Partial<GameState> = {}): void {
  useGameStore.setState(useGameStore.getInitialState(), true);
  game().newGame(HERO);
  useGameStore.setState(changes);
}
