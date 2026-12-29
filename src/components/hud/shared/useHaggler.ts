'use client';
// what the player brings to a bargain, for the panels that show a price: the store reckons by the same (data/pricing.ts)
import { haggleOf, type Haggler } from '@/game/data/pricing';
import { useGameStore } from '@/game/store/gameStore';

export function useHaggler(): Haggler {
  const attrSpent = useGameStore((s) => s.attrSpent), perks = useGameStore((s) => s.perks);
  const character = useGameStore((s) => s.character), gifts = useGameStore((s) => s.gifts);
  return haggleOf({ attrSpent, perks, character, gifts });
}
