'use client';
// Where the player is, as far as that is another place than the homestead. The places of the realm lie there all the time
// (components/realm/Lands.tsx): there is no more to do here than to say that they stand in one. What is behind a door of its own is
// drawn while they are in there and not before: a challenge ground that the game has laid (components/places/), the Crypt, the
// arena. (What stands about in a place is Scenery.tsx's, the light over it DayNight.tsx's.)
import { useLayoutEffect } from 'react';
import { isFree } from '@/game/garrisons';
import { layTown } from '@/game/growing';
import { useGameStore } from '@/game/store/gameStore';
import { isChallengeGround, WORLD_DESTINATION_BY_ID, type WorldDestination } from '@/game/data/worlds';
import { arenaState } from '@/game/arena';
import { destinationGroundY, getMountedRegion, homeGroundY, isLaid, sampleTemplateGroundY, standIn, visitedValley } from '@/game/ground';
import { inRealm } from '@/game/realm/plan';
import ChallengeGround from '../places/ChallengeGround';
import Lands from '../realm/Lands';
import DungeonScene from './DungeonScene';
import ArenaScene from './ArenaScene';
import { useGroundVersion } from './useGround';
import { exposeDebug } from '@/lib/debugHooks';

/** (built anew on every visit) */
function BehindADoor({ dest }: { dest: WorldDestination }) {
  return (
    <group key={dest.id} position={[dest.origin.x, 0, dest.origin.z]}>
      {dest.id === 'dungeon' ? <DungeonScene /> : dest.id === 'arena' ? <ArenaScene envId={arenaState.env} />
        : isChallengeGround(dest.id) && <ChallengeGround dest={dest} />}
    </group>
  );
}

// debug/test access only: a live check asks the ground itself how high it is
exposeDebug('__kkworld', {
  sampleTemplateGroundY, destinationGroundY, getMountedRegion, homeGroundY, visitedValley,
});

export default function TemplateWorld() {
  const destination = useGameStore((s) => s.destination), laid = useGroundVersion();
  // (a place behind a door lays its own ground as it comes: useVisitedGround)
  useLayoutEffect(() => { if (inRealm(destination)) standIn(destination); }, [destination]);
  // a plot that lies where nobody can get to it is brought down into the valley as soon as they come there
  useLayoutEffect(() => { if (destination && isLaid(destination)) useGameStore.getState().bringPlotIn(destination); }, [destination, laid]);
  // ...and then what is built there for the phase that it is in, or is growing to, is set out (game/growing.ts)
  const phase = useGameStore((s) => { const it = destination ? s.settlements[destination] : undefined; return it && isFree(it) ? Math.max(it.growthTier ?? 0, it.growing?.to ?? 0) : -1; });
  useLayoutEffect(() => { if (phase >= 0) layTown(destination); }, [destination, laid, phase]);
  return (
    <>
      <Lands />
      {!inRealm(destination) && <BehindADoor dest={WORLD_DESTINATION_BY_ID[destination!]} />}
    </>
  );
}
