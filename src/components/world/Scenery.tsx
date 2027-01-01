'use client';
// What stands about in the place where the player is and in those they can see from there (game/realm/about.ts), as game/scenery.ts
// has it: a castle, a court, a guild's hall, Storm's ring, a camp. In the world's coordinates, on the ground.
import { useState } from 'react';
import { useRafPoll } from '@/components/hud/useRafPoll';
import { playerState } from '@/game/playerState';
import { inRealm } from '@/game/realm/plan';
import { COUNTRYSIDE, sceneryIn, type Setting } from '@/game/scenery';
import { useGameStore } from '@/game/store/gameStore';
import { usePlacesAbout } from '../realm/useAbout';
import Dressing from './Dressing';
import Grounded from './Grounded';

function Of({ world }: { world: string | null }) {
  // some of it comes and goes by what is in no store (a camp that burns, a siege): the list is another one then
  const [, look] = useState(() => sceneryIn(world));
  useRafPoll(200, () => look(sceneryIn(world)));
  return sceneryIn(world).filter((setting) => !COUNTRYSIDE.includes(setting)).map(({ of, ...at }) => (
    <Grounded key={`${at.x} ${at.z}`} world={world} {...at}><Dressing of={of} /></Grounded>
  ));
}

/** How far off one sees what stands by the roads of the open country, and how much farther one has to go for it to be away again. */
const SEEN = 420, STAYS = 1.15;
function ByTheRoads() {
  const [near, setNear] = useState<readonly Setting[]>([]);
  useRafPoll(500, () => {
    const isOut = inRealm(useGameStore.getState().destination);
    setNear((was) => {
      const now = isOut ? COUNTRYSIDE.filter((it) => Math.hypot(it.x - playerState.x, it.z - playerState.z) < SEEN * (was.includes(it) ? STAYS : 1)) : [];
      return now.length === was.length && now.every((it, i) => it === was[i]) ? was : now;
    });
  });
  return near.map(({ of, ...at }) => <Grounded key={`${at.x} ${at.z}`} world={null} {...at}><Dressing of={of} /></Grounded>);
}

export default function Scenery() {
  const places = usePlacesAbout();
  return <>{places.map((world) => <Of key={world} world={world} />)}<ByTheRoads /></>;
}
