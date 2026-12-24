'use client';
// G-14b · Richard's Challenge VI on its ground: his finished jail by the workbench, to be painted, until the player has
// raised his own; then Cedric the Bull, empty hands up before him, marched to it by Princess Storm, her sword drawn, and
// locked in, and her on guard before its door until the challenge is done (game/campaignMarch.ts has where they are, and
// when; game/campaign.ts whether they are there; JailModel.tsx swings the door). Figures of the challenge's, like
// Challenge IV's soldiers and V's Cedric: no NPC, nothing to speak to or to fight. Mounted in ChallengeRunner.tsx, in
// world metres, each on the bake's ground under it.
import { Suspense, useRef, useState } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { useGameStore } from '@/game/store/gameStore';
import { campaignMarch, campaignModel } from '@/game/campaign';
import { marchAt, marchState, stepMarch } from '@/game/campaignMarch';
import { trialRunning } from '@/game/trials';
import { playerState } from '@/game/playerState';
import { NPC_BY_ID } from '@/game/data/npcs';
import { audio } from '@/lib/audio';
import type { RiggedMinifig } from '@/lib/minifigRig';
import RiggedFigure, { useIdleFidget } from '../character/RiggedFigure';
import { HeldSword } from '../character/Equipment';
import { CEDRIC_CONFIG } from '../world/CedricCamp';
import JailModel from '../world/JailModel';
import { destinationGroundY } from '../world/TemplateWorld';
import { useWorldFrame } from '../world/useWorldFrame';

const WALK = 'anim_c_walk';
/** what Cedric does as he speaks from behind the bars (c1s03t1b, "I should be ruling the Knights' Kingdom!") */
const HIS_LINE = 'c1s03t1b';
const HIS_ACT = 'anim_c_angry';
/** the march waits this long for its figures to load, and no longer: without them it is marched unseen, and the challenge
 *  goes on */
const LOAD_SECONDS = 6;

/** the sounds of it: the door's swing, Storm's own hail as she brings him on (wordless, snd034), the bars falling to */
const CUES = {
  open: ['door_open', 0.8], storm: ['greeting_storm', 0.9], shut: ['portcullis', 0.9],
} as const;

/** how far a figure turns in a second, at most by the shorter way, toward the way it goes */
const TURN_RATE = 6;

function March() {
  const cedric = useRef<Group>(null);
  const storm = useRef<Group>(null);
  const loaded = useRef(0);
  const waited = useRef(0);
  const [hers, setHers] = useState<RiggedMinifig | null>(null);
  const [walking, setWalking] = useState({ cedric: false, storm: false });
  const [inside, setInside] = useState(false);
  const [speaks, setSpeaks] = useState(false);
  const idle = useIdleFidget();

  useWorldFrame((_, dt) => {
    const st = useGameStore.getState();
    const march = campaignMarch(st.destination, st.campaign, st.buildings);
    if (!march) return;
    const first = marchState.jail === null;
    waited.current += dt;
    if (loaded.current >= 2 || waited.current > LOAD_SECONDS) {
      stepMarch(st.destination, march, playerState, trialRunning(st.destination!), dt, (what, at) => audio.playAt(...soundOf(what, at)));
    }
    const now = marchAt(march.jail, marchState.jail ? marchState.t : 0);
    for (const [g, m] of [[cedric.current, now.cedric], [storm.current, now.storm]] as const) {
      if (!g) continue;
      g.position.set(m.x, destinationGroundY(m.x, m.z), m.z);
      const off = Math.atan2(Math.sin(m.yaw - g.rotation.y), Math.cos(m.yaw - g.rotation.y));
      g.rotation.y = first || Math.abs(off) < TURN_RATE * dt ? m.yaw : g.rotation.y + Math.sign(off) * TURN_RATE * dt;
    }
    const on = !marchState.held && marchState.jail !== null;
    const gait = { cedric: on && now.cedric.walking, storm: on && now.storm.walking };
    if (gait.cedric !== walking.cedric || gait.storm !== walking.storm) setWalking(gait);
    if (marchState.shut !== inside) setInside(marchState.shut);
    const says = audio.voiceLine === HIS_LINE;
    if (says !== speaks) setSpeaks(says);
  });

  return (
    <>
      <group ref={cedric}>
        {/* bare-handed (`keepProps` off: no weapon of his own), his hands up until the door is shut on him */}
        <RiggedFigure
          config={CEDRIC_CONFIG} height={1.9} lodExempt handsUp={!inside}
          clip={walking.cedric ? WALK : speaks ? HIS_ACT : inside ? idle.clip : 'anim_r_restpose'}
          loop={speaks && !walking.cedric ? false : walking.cedric || !inside || idle.loop}
          onClipEnd={idle.onClipEnd} onReady={() => { loaded.current++; }}
        />
      </group>
      <group ref={storm}>
        <RiggedFigure
          config={NPC_BY_ID.storm.config} height={1.75} lodExempt clip={walking.storm ? WALK : 'anim_r_restpose'}
          onReady={(rig) => { loaded.current++; setHers(rig); }}
        />
        {hers && createPortal(<HeldSword side={-1} />, hers.joints.rightarm)}
      </group>
    </>
  );
}

function soundOf(what: keyof typeof CUES, at: { x: number; z: number }) {
  const [name, volume] = CUES[what];
  return [name, at.x, at.z, volume] as const;
}

function Model({ x, z, yaw, world }: { x: number; z: number; yaw: number; world: string | null }) {
  const group = useRef<Group>(null);
  useFrame(() => { group.current?.position.setY(destinationGroundY(x, z)); });
  return <group ref={group} position={[x, 0, z]} rotation-y={yaw}><JailModel world={world} /></group>;
}

export default function CampaignMarch() {
  const destination = useGameStore((s) => s.destination);
  const campaign = useGameStore((s) => s.campaign);
  const buildings = useGameStore((s) => s.buildings);
  const model = campaignModel(destination, campaign);
  const march = campaignMarch(destination, campaign, buildings);
  // no march there: what is kept of one (gone from the ground half-way, the jail taken down) is let go
  useFrame(() => {
    const st = useGameStore.getState();
    if (marchState.ground !== null && !campaignMarch(st.destination, st.campaign, st.buildings)) stepMarch(null, null, playerState, false, 0, () => {});
  });
  return (
    <>
      {model && <Model {...model} world={destination} />}
      {march && <Suspense fallback={null}><March key={march.jail.id} /></Suspense>}
    </>
  );
}
