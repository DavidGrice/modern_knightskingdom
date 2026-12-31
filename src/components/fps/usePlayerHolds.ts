// What the player has in hand (game/inHand.ts), for a component that draws it.
import { useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { sameMake } from '@/game/crafting/designs';
import { playerHolds, type PlayerHolds } from '@/game/inHand';

/** It is asked every frame, and the component renders again only as it changes. */
export function usePlayerHolds(): PlayerHolds {
  const [holds, setHolds] = useState(playerHolds);
  useFrame(() => {
    const now = playerHolds();
    if (now.has !== holds.has || !sameMake(now.design, holds.design) || now.loaded !== holds.loaded || now.shield !== holds.shield || now.shieldMetal !== holds.shieldMetal) setHolds(now);
  });
  return holds;
}
