'use client';
// Runs the homestead's defences that work by themselves (game/emplacements.ts), wherever the player is.
import { tickEmplacements } from '@/game/emplacements';
import { useWorldFrame } from './useWorldFrame';

export default function Emplacements() {
  useWorldFrame((_, dt) => tickEmplacements(dt));
  return null;
}
