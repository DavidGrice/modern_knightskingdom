'use client';
// What the siege engines have let go, on its way through the air: the very stone, bolt or missile that lay on the engine
// (game/siege.ts).
import { Suspense, useMemo } from 'react';
import { BUILDABLE_BY_ID, heightOf } from '@/game/data/buildables';
import { stepShots, useSiegeStore, type EngineShot } from '@/game/siege';
import { useGameStore } from '@/game/store/gameStore';
import { layInFlight, loadOf } from '../world/engineInView';
import { useNormalizedProp } from '../world/PropModel';
import { useWorldFrame } from '../world/useWorldFrame';

function InFlight({ shot }: { shot: EngineShot }) {
  const { type } = shot.load;
  const model = useNormalizedProp(BUILDABLE_BY_ID[type].model!, heightOf(type));
  const thing = useMemo(() => loadOf(shot.load, model), [shot, model]);
  useWorldFrame(() => {
    const { pos: { x, y, z }, flown } = shot;
    thing.visible = flown > 0; // (until then it is drawn on its engine)
    thing.position.set(x, y, z);
    layInFlight(thing, shot, flown);
  });
  return <primitive object={thing} visible={false} />;
}

/** All of them go on their way, in every world (a home engine fires on while the player is away); those in the player's are
 *  drawn. */
export default function EngineShots() {
  const shots = useSiegeStore((s) => s.shots);
  const destination = useGameStore((s) => s.destination);
  useWorldFrame(stepShots);
  return (
    <>
      {shots.filter(({ world = null }) => world === destination).map((shot) => (
        <Suspense key={shot.id} fallback={null}><InFlight shot={shot} /></Suspense>
      ))}
    </>
  );
}
