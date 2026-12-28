'use client';
// Samples every frame into the fpsMeter leaf module (game/fpsMeter.ts), where the HUD reads it (components/hud/Status.tsx).
// A normal (priority-0) useFrame subscriber: it takes no part in PostProcessing.tsx's own drawing of the frame.
import { useFrame } from '@react-three/fiber';
import { sampleFrame } from '@/game/fpsMeter';

export default function FpsMeter() {
  useFrame((_, dt) => {
    sampleFrame(dt);
  });
  return null;
}
