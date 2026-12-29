'use client';
// Marks the enemies in sight once the player has asked for it (game/marking.ts): with this frame's camera, for it alone knows
// who is on the screen.
import { canDo } from '@/game/hotkeys';
import { marking, markSeen } from '@/game/marking';
import { useGameStore } from '@/game/store/gameStore';
import { foesInView } from '../fps/marksInView';
import { useWorldFrame } from '../world/useWorldFrame';

export default function Marking() {
  useWorldFrame(({ camera }) => {
    if (!marking.asked) return;
    marking.asked = false;
    if (!canDo('mark')) return; // (a window has opened since, or the view from above)
    const { seen, focus } = foesInView(camera, useGameStore.getState().destination);
    markSeen(seen, focus);
  });
  return null;
}
