'use client';
// G-16a · ticks the storming of an outlaw band's camp (game/hideoutAssault.ts, on game/assault.ts's runner) — as
// SettlementRaidRunner.tsx ticks a settlement's raid: mounted beside it in GameWorld.tsx, it renders nothing, and the
// tick returns at once while the player stands at no band's camp. What has to be a component's is only the frame
// subscription and the paused return: the assault's own state is module state, which a remount does not reset.
import { useFrame } from '@react-three/fiber';
import { useGameStore } from '@/game/store/gameStore';
import { tickHideoutAssault } from '@/game/hideoutAssault';

export default function HideoutAssaultRunner() {
  useFrame((_, dt) => {
    if (useGameStore.getState().paused) return;
    tickHideoutAssault(dt);
  });
  return null;
}
