'use client';
// What stands at a destination, drawn about its own origin: its placed pieces, the court while it is there, its people
// and props, its dressing. SCOPED_DESTINATIONS (data/worlds.ts) are the places that have any: the templates and the
// challenge grounds. The Crypt and the arena draw their own (TemplateWorld.tsx), and home's things are drawn in the
// world's coordinates by the components beside this one in GameWorld.tsx.
//
// Every child is given positions as its records hold them, in the world's coordinates, and takes the origin off where it
// writes one. What asks how high the ground is (game/ground.ts) or reads a matrixWorld keeps to the world's.
import { useGameStore } from '@/game/store/gameStore';
import { SCOPED_DESTINATIONS, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { DestinationBuildings } from './Buildings';
import { DestinationCourtNpcs } from './Npc';
import { DestinationPopulation } from './TemplatePopulation';
import { DestinationCourtDressing } from './CourtDressing';

export default function DestinationScope() {
  const destination = useGameStore((s) => s.destination);
  if (!destination || !SCOPED_DESTINATIONS.has(destination)) return null;
  const dest = WORLD_DESTINATION_BY_ID[destination];
  if (!dest) return null;
  return (
    // (keyed: travelling on from one destination to another mounts all of it afresh)
    <group key={destination} position={[dest.origin.x, 0, dest.origin.z]}>
      <DestinationBuildings dest={dest} />
      <DestinationCourtNpcs dest={dest} />
      <DestinationPopulation dest={dest} />
      <DestinationCourtDressing dest={dest} />
    </group>
  );
}
