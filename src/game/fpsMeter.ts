'use client';
// How many pictures a second the world is drawn in: written every frame from within the Canvas (components/world/FpsMeter.tsx),
// read now and then by the HUD outside of it (components/hud/Status.tsx), where the player has asked to see it.
export const fpsMeter = { value: 0 };

/** exponential rolling average — smooths frame-to-frame jitter into a
 *  readable number without a full sample-window buffer */
export function sampleFrame(dt: number): void {
  if (dt <= 0) return;
  const instant = 1 / dt;
  fpsMeter.value = fpsMeter.value === 0 ? instant : fpsMeter.value + (instant - fpsMeter.value) * 0.1;
}
