'use client';
// What stands about in the place where the player is and in those they can see from there (game/realm/about.ts), as game/scenery.ts
// has it: a castle, a court, a guild's hall, Storm's ring, a camp. In the world's coordinates, on the ground.
import { useState } from 'react';
import { useRafPoll } from '@/components/hud/useRafPoll';
import { sceneryIn } from '@/game/scenery';
import { usePlacesAbout } from '../realm/useAbout';
import Dressing from './Dressing';
import Grounded from './Grounded';

function Of({ world }: { world: string | null }) {
  // some of it comes and goes by what is in no store (a camp that burns, a siege): the list is another one then
  const [, look] = useState(() => sceneryIn(world));
  useRafPoll(200, () => look(sceneryIn(world)));
  return sceneryIn(world).map(({ of, ...at }) => (
    <Grounded key={`${at.x} ${at.z}`} world={world} {...at}><Dressing of={of} /></Grounded>
  ));
}

export default function Scenery() {
  return usePlacesAbout().map((world) => <Of key={world} world={world} />);
}
