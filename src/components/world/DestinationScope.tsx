'use client';
// Who and what is at a destination, drawn about its own origin: its placed pieces and its people. SCOPED_DESTINATIONS
// (data/worlds.ts) are the places that have any: the templates and the challenge grounds. The Crypt and the arena draw
// their own (TemplateWorld.tsx), and home's things, and what dresses the places the people keep (Scenery.tsx), are drawn in
// the world's coordinates by the components beside this one in GameWorld.tsx.
//
// Every child is given positions as its records hold them, in the world's coordinates, and takes the origin off where it
// writes one. What asks how high the ground is (game/ground.ts) or reads a matrixWorld keeps to the world's.
import { useGameStore } from '@/game/store/gameStore';
import { SCOPED_DESTINATIONS, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { usePlacesAbout } from '../realm/useAbout';
import { DestinationBuildings } from './Buildings';
import { DestinationCourtNpcs } from './Npc';

export default function DestinationScope() {
  const destination = useGameStore((s) => s.destination);
  // (what stands in the places one can see from here is there as well, but nobody who lives there)
  return usePlacesAbout().filter((place) => SCOPED_DESTINATIONS.has(place ?? '')).map((place) => {
    const dest = WORLD_DESTINATION_BY_ID[place!];
    return (
      <group key={dest.id} position={[dest.origin.x, 0, dest.origin.z]}>
        <DestinationBuildings dest={dest} />
        {place === destination && <DestinationCourtNpcs dest={dest} />}
      </group>
    );
  });
}
