'use client';
// What stands about in the world where the player is, as game/scenery.ts has it: a court, a guild's hall, Storm's ring, a
// camp. In the world's own coordinates, on the ground.
import { useState } from 'react';
import { useRafPoll } from '@/components/hud/useRafPoll';
import { sceneryIn } from '@/game/scenery';
import { useGameStore } from '@/game/store/gameStore';
import Dressing from './Dressing';
import Grounded from './Grounded';

export default function Scenery() {
  const destination = useGameStore((s) => s.destination);
  // some of it comes and goes by what is in no store (a camp that burns, a siege): the list is another one then
  const [, look] = useState(() => sceneryIn(destination));
  useRafPoll(200, () => look(sceneryIn(useGameStore.getState().destination)));
  return sceneryIn(destination).map(({ of, ...at }) => (
    <Grounded key={`${destination} ${at.x} ${at.z}`} {...at}><Dressing of={of} /></Grounded>
  ));
}
