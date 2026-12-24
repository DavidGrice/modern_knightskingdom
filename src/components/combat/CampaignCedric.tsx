'use client';
// G-14a · Cedric the Bull at Challenge Ground V, come to jeer at Richard's jail (game/campaign.ts's campaignCedric: from
// the barred window's laying until the challenge is done). A figure of the challenge's, like Challenge IV's soldiers: no
// NPC, nothing to speak to or to fight. He fidgets as he does at his camp, and acts out each of his own lines as it is
// said. Mounted in ChallengeRunner.tsx; loaded only once he turns up. In world metres, on the bake's ground under him.
import { Suspense, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGameStore } from '@/game/store/gameStore';
import { campaignCedric } from '@/game/campaign';
import { audio } from '@/lib/audio';
import RiggedFigure, { useIdleFidget } from '../character/RiggedFigure';
import { CEDRIC_CONFIG } from '../world/CedricCamp';
import { Grounded } from '../world/SceneDressing';

/** what he does as each of his lines is said: the jeer, the regret, "Oh No!" and the falling notes after it */
const ACTS: Readonly<Record<string, string>> = {
  c5s04t3b: 'anim_c_pleased', c5s04t4b: 'anim_c_angry', c5s06t2a: 'anim_c_surprisejump', c5s06t2b: 'anim_c_sad',
};

function Cedric({ x, z, yaw }: { x: number; z: number; yaw: number }) {
  const [act, setAct] = useState<string | null>(null);
  const idle = useIdleFidget();
  useFrame(() => {
    const now = ACTS[audio.voiceLine ?? ''] ?? null;
    if (now !== act) setAct(now);
  });
  return (
    // a figure's face is +z; a look yaw of 0 is -z
    <Grounded x={x} z={z} yaw={yaw + Math.PI}>
      <RiggedFigure config={CEDRIC_CONFIG} height={1.9} keepProps clip={act ?? idle.clip} loop={act ? false : idle.loop} onClipEnd={idle.onClipEnd} />
    </Grounded>
  );
}

export default function CampaignCedric() {
  const destination = useGameStore((s) => s.destination);
  const campaign = useGameStore((s) => s.campaign);
  const stand = campaignCedric(destination, campaign);
  return stand && <Suspense fallback={null}><Cedric x={stand.x} z={stand.z} yaw={stand.yaw} /></Suspense>;
}
