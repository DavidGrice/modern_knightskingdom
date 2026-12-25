'use client';
import { useFrame, type RootState } from '@react-three/fiber';
import { MAX_STEP_S } from '@/game/clock';
import { useGameStore } from '@/game/store/gameStore';

/** Who comes before all that takes its turn in a frame as it was mounted: the clock everybody reads, and then the player,
 *  whom their camera, their horse and whoever looks at them go by. (A number below 0 leaves the drawing to whoever has it;
 *  one above 0, as PostProcessing's, takes it over.) */
export const CLOCK_FIRST = -2;
export const THEN_THE_PLAYER = -1;

/** `useFrame` for whatever lives in the game's world: `step` is not called while the game is paused, and is handed the
 *  seconds of play the frame is worth (never over MAX_STEP_S: a tab brought back is not one stride of ten minutes).
 *  Anything that moves, fights or counts down goes through here rather than useFrame, so that no one has to remember
 *  either: the guards once fought on, unanswered, against raiders the pause had frozen. */
export function useWorldFrame(step: (state: RootState, dt: number) => void, priority?: number): void {
  useFrame((state, rawDt) => {
    if (useGameStore.getState().paused) return;
    step(state, Math.min(rawDt, MAX_STEP_S));
  }, priority);
}
