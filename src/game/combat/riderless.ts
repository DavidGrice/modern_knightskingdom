// The horse of somebody thrown from the saddle: it bolts, out along the road, and is gone. (Drawn, and moved, by
// components/combat/Riderless.tsx. The horses that one can ride are game/riding.ts's.)
import { create } from 'zustand';
import type { NavAgent } from '../nav/steering';
import { onSessionReset } from '../store/sessionHooks';

export interface Riderless extends NavAgent {
  asset: string;
  yaw: number;
  /** for so many seconds it has run */
  ran: number;
}

export const useRiderless = create<{ horses: readonly Riderless[] }>(() => ({ horses: [] }));

let seq = 0;
export const bolts = (asset: string, { x, z, yaw }: { x: number; z: number; yaw: number }): void =>
  useRiderless.setState((s) => ({ horses: [...s.horses, { id: `riderless${seq++}`, asset, x, z, yaw, ran: 0 }] }));
export const isGone = (horse: Riderless): void => useRiderless.setState((s) => ({ horses: s.horses.filter((h) => h !== horse) }));

onSessionReset(() => useRiderless.setState({ horses: [] }));
