// One look at everybody who is a prisoner, or was one, and whether they are where they should be: once in a frame
// (components/encounters/Roads.tsx).
import { useGameStore } from '../store/gameStore';
import './breakout';
import { stepFreed } from './freed';
import { stepInmates } from './inmates';
import { stepLed } from './led';

export function stepPrisoners(): void {
  stepFreed(useGameStore.getState().destination ?? null);
  stepLed();
  stepInmates();
}
