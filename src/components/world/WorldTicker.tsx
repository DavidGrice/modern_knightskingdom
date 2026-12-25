'use client';
// Wave 65.1 (F-14) · runs the world's ticks while the player controller cannot: in build mode (GameWorld swaps the
// controller out for BuildController) and behind a panel (the controller holds still) — the build challenge's
// countdown, and the half-second sweep that grows the crops, brings the felled trees back and the newcomers in
// (game/worldTick.ts's tickWorldHeld). Paused or in a ceremony, nobody runs them (worldTickOwner, the owner's OD-08).
// Mounted always, beside the controller; renders nothing.
//
// Its frame comes first (useWorldFrame.ts): it moves the game's clock on (game/clock.ts), which then reads the same to
// everyone in the frame, and opens the frame (beginWorldFrame) for the once-a-frame claim the controller makes too.
import { gameClock } from '@/game/clock';
import { useGameStore } from '@/game/store/gameStore';
import { playerState } from '@/game/playerState';
import { beginWorldFrame, claimWorldTicks, tickWorldHeld, worldTickOwner } from '@/game/worldTick';
import { CLOCK_FIRST, useWorldFrame } from './useWorldFrame';

export default function WorldTicker() {
  useWorldFrame((_, dt) => {
    gameClock.advance(dt);
    beginWorldFrame();
    const st = useGameStore.getState();
    if (worldTickOwner(st) !== 'ticker' || !claimWorldTicks()) return;
    tickWorldHeld(st, playerState.x, playerState.z, dt);
  }, CLOCK_FIRST);

  return null;
}
