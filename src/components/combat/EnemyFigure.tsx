'use client';
// CLN-13 · an enemy's figure: its minifig (game/data/enemies.ts's KIND_FIGURE) and what it holds, and — for one of
// Cedric's riders — the horse under it. Enemies.tsx's Enemy draws it inside the group its frame (game/enemyAi/step.ts)
// stands and turns. G-06 · and a thief's load on his back, once he has one.
// G-10 · his attack clip played once a swing, at his swing's timeScale (game/enemyAi/engage.ts's swingOf). G-11 · and
// a fall and the stand from it played once each knockdown (game/combat/knockdown.ts).
import { Suspense, useEffect, useRef } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { Armed } from '../character/gear/held';
import type { EnemyData } from '@/game/combat';
import RiggedProp from '../world/RiggedProp';
import RiggedFigure from '../character/RiggedFigure';
import { SADDLE_Y } from '@/lib/horses';
import { preloadClip, type RiggedMinifig } from '@/lib/minifigRig';
import type { RiggedProp as RiggedHorse } from '@/lib/propRig';
import { AT_THE_READY, HANDS_UP, SEATED } from '@/lib/rig/stances';
import { MODELS } from '@/game/data/dressing';
import { haulOf } from '@/game/plunder';
import PropModel from '../world/PropModel';
import { KIND_FIGURE } from '@/game/data/enemies';
import { CLIP_TIMING, enemyArms } from '@/game/combat/fightClips';
import { knockClips, knockPlay } from '@/game/combat/knockdown';
import { swingOf } from '@/game/enemyAi/engage';
import { carriesTorch } from '@/game/nightLights';
import { markOf } from '@/game/markedFoes';
import type { EnemyCue } from '@/game/enemyAi/frame';

/** G-06 · what a thief's load is drawn with, and how it lies against his back (0.175 m behind the body joint): a barrel
 *  upright, and a crate on end, its open side to him */
const LOADS: { model: string; at: [x: number, y: number, z: number]; tipped: number }[] = [
  { model: MODELS.barrel.model, at: [0, 0, -0.18 - MODELS.barrel.size[2] / 2], tipped: 0 },
  { model: MODELS.crate.model, at: [0, 0.3, -0.18 - MODELS.crate.size[1]], tipped: Math.PI / 2 },
];

/** G-06 · A thief's load, slung on his back (the body joint, behind the chest the chestplate covers), drawn from the
 *  first good he takes until he falls or is gone — a barrel or a crate by his id, so that a thief can be told from a
 *  fighter at a distance. His haul changes in place (blows.ts's takeFromStore), so it is looked at every frame. */
function CarriedLoad({ data }: { data: EnemyData }) {
  const group = useRef<Group>(null);
  const load = LOADS[data.id % LOADS.length];
  useFrame(() => {
    if (group.current) group.current.visible = haulOf(data.carried) > 0;
  });
  return (
    <group ref={group} position={load.at} rotation-x={load.tipped} visible={false}>
      <Suspense fallback={null}>
        <PropModel url={load.model} />
      </Suspense>
    </group>
  );
}

export default function EnemyFigure({ data, clip, cue, ridePace, climbs, rig, onReady, onHorse }: {
  data: EnemyData;
  clip: string;
  /** G-10 · the swing his attack clip is played for */
  cue: EnemyCue;
  /** how fast a mounted raider is really travelling, for its horse's walk */
  ridePace: number;
  /** whether he is on the raiders' ladder */
  climbs: boolean;
  /** the figure's rig once it has loaded, for what it holds */
  rig: RiggedMinifig | null;
  onReady: (rig: RiggedMinifig) => void;
  /** and the horse's, a rider's */
  onHorse: (rig: RiggedHorse) => void;
}) {
  // G-10 · his attack clip, once a swing: from its first frame for a shot drawn to its release, from its hit for a blow
  // that landed at once (a caster's swing at one of the player's side plays his spell's clip so)
  const swing = swingOf(data);
  const attacking = clip === swing.clip;
  // G-10 · his attack clip fetched as he comes on, not at his first swing: a clip loads on its first play, and he stands
  // at rest till that swing (step.ts), so nothing else would ask for it sooner
  useEffect(() => { preloadClip(swing.clip); }, [swing.clip]);
  // G-11 · a fall or a stand from one: once from its start on each knockdown (`knocks`), its last frame held as the
  // next is asked for — every other clip but the attack loops — and fetched as he comes on, as the attack is. No rider
  // is knocked from his saddle, but for a captain who is beaten (game/combat/beaten.ts).
  const knock = knockPlay(clip);
  const arms = enemyArms(data), { shield } = arms;
  // (at the battlements both his hands are on his crossbow)
  const torch = carriesTorch(data) && !data.mob.postSocket && data.mob.state !== 'dying';
  const falls = !data.mountAsset || !!data.leads;
  useEffect(() => { if (falls) for (const c of knockClips(shield)) preloadClip(c); }, [shield, falls]);
  return (
    <>
      {/* Wave 36 (A3): one of Cedric's own tethered chargers — the same
          RiggedProp + gaitSpeed pattern Defenders.tsx already uses for a
          mounted defender's own horse, so this reuses a shipped rig rather
          than inventing a second one. */}
      {data.mountAsset && (
        <Suspense fallback={null}>
          <RiggedProp assetId={data.mountAsset} gaitSpeed={ridePace} onReady={onHorse} />
        </Suspense>
      )}
      <group position-y={data.mountAsset ? SADDLE_Y : 0}>
        <RiggedFigure
          config={data.who?.look ?? KIND_FIGURE[data.kind]}
          stance={data.mountAsset ? SEATED : climbs ? HANDS_UP : data.mob.postSocket && !knock ? AT_THE_READY : null}
          clip={clip}
          loop={!attacking && !knock}
          timeScale={knock ? knock.timeScale : attacking ? swing.timeScale : 1.15}
          cue={knock ? data.mob.knocks : cue.n}
          from={knock ? knock.from : attacking && !cue.held ? CLIP_TIMING[clip].hit : 0}
          onReady={onReady}
          // (whom the player has marked is seen as far off as his mark is)
          lodExempt={() => markOf(data.id) !== null}
        />
        {/* the crown's knights fight under the lion, and so does a captain who has taken the player's shield; every other foe
            is Cedric's man, or fights like one */}
        {rig && <Armed rig={rig} arms={arms} crest={data.who?.crest ?? (data.kind === 'royal' ? 'lion' : 'bull')} torch={torch} />}
        {rig && data.thief && createPortal(<CarriedLoad data={data} />, rig.joints.body)}
      </group>
    </>
  );
}
