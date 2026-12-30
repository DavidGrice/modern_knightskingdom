'use client';
// Whoever the player jousts against at the Tourney Grounds, on his horse: game/tilt/ says where he is, and this draws him there, and
// the horses of those who wait to ride on a feast day. He
// is no enemy, and nothing of the fighting knows of him. The player's own horse is MountedHorse.tsx's, the lance in their
// hand fps/Viewmodel.tsx's, and the rail between the two part of the scenery (game/scenery.ts).
import { Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { LISTS_WAITING } from '@/game/data/dressing';
import { RIVALS, type Opponent } from '@/game/data/tilt';
import { EAST, figureTurn } from '@/game/facing';
import { groundYIn } from '@/game/ground';
import { LISTS, LISTS_WORLD } from '@/game/tilt/grounds';
import { fell, hisPace, rider } from '@/game/tilt/lists';
import { useLists, type Joust } from '@/game/tilt/now';
import { SADDLE_Y } from '@/lib/horses';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { preloadClip } from '@/lib/rig/clips';
import { COUCHED } from '@/lib/rig/stances';
import { Armed } from '../character/gear/held';
import RiggedFigure from '../character/RiggedFigure';
import Grounded from './Grounded';
import RiggedProp from './RiggedProp';
import { useWorldFrame } from './useWorldFrame';

const LANCE = { weapon: 'lance', shield: true } as const;
const FALLS = 'anim_g_fallbackwardwithshield';
/** how long he is in the air, and how far behind his saddle he comes down (metres) */
const IN_THE_AIR = 0.45, BEHIND = 1.6;

function Rider({ joust: { foe, tilt } }: { joust: Joust }) {
  const horse = useRef<THREE.Group>(null), man = useRef<THREE.Group>(null);
  const [gait, setGait] = useState(0), [isDown, setDown] = useState(false), [rig, setRig] = useState<RiggedMinifig | null>(null);
  useEffect(() => { preloadClip(FALLS); }, []);
  useWorldFrame(() => {
    const at = rider(tilt, 'his'), down = fell(tilt, 'his'), pace = Math.round(hisPace(tilt));
    if (pace !== gait) setGait(pace);
    if (!!down !== isDown) setDown(!!down);
    horse.current?.position.set(at.x, groundYIn(LISTS_WORLD, at.x, at.z), at.z);
    horse.current?.rotation.set(0, figureTurn(at.yaw), 0);
    if (!man.current) return;
    if (!down) {
      man.current.position.set(at.x, groundYIn(LISTS_WORLD, at.x, at.z) + SADDLE_Y, at.z);
      man.current.rotation.y = figureTurn(at.yaw);
      return;
    }
    // (off over the tail of his horse, and down on his back)
    const t = Math.min(1, down.ago / IN_THE_AIR), x = down.x + Math.sin(down.yaw) * BEHIND * t, z = down.z + Math.cos(down.yaw) * BEHIND * t;
    man.current.position.set(x, groundYIn(LISTS_WORLD, x, z) + SADDLE_Y * (1 - t * t), z);
    man.current.rotation.y = figureTurn(down.yaw);
  });
  return (
    <>
      <group ref={horse}><RiggedProp assetId={foe.horse} gaitSpeed={gait} /></group>
      <group ref={man}>
        <RiggedFigure config={foe.look} stance={isDown ? null : COUCHED} clip={isDown ? FALLS : 'anim_r_restpose'} loop={!isDown} onReady={setRig} lodExempt />
        {rig && <Armed rig={rig} arms={LANCE} crest={foe.crest ?? 'lion'} />}
      </group>
    </>
  );
}

/** the horse of somebody who waits there on a feast day for the player to ride against him, beside his place */
function Waiting({ foe, at }: { foe: Opponent; at: { x: number; z: number } }) {
  return <Grounded x={LISTS.x + at.x} z={LISTS.z + at.z} yaw={figureTurn(EAST)}><RiggedProp assetId={foe.horse} gaitSpeed={0} /></Grounded>;
}

export default function Lists() {
  const joust = useLists((s) => s.joust), waiting = useLists((s) => s.waiting);
  return (
    <>
      {joust && <Suspense fallback={null}><Rider joust={joust} /></Suspense>}
      {waiting.map((foe) => <Suspense key={foe.id} fallback={null}><Waiting foe={foe} at={LISTS_WAITING[RIVALS.indexOf(foe)].horse} /></Suspense>)}
    </>
  );
}
