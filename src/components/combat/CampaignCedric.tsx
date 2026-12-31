'use client';
// Cedric the Bull at a challenge ground (game/campaign.ts's campaignCedric): at the first the player is led up to him, at the
// second he turns up to jeer at them, and at the fifth (G-14a) at Richard's jail, from the barred window's laying on. A figure of the challenge's, like Challenge IV's soldiers: no
// NPC, nothing to speak to or to fight. He fidgets as he does at his camp, and acts out each of his own lines as it is
// said. Mounted in ChallengeRunner.tsx; loaded only once he turns up. In world metres, on the ground under him.
import { Suspense, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGameStore } from '@/game/store/gameStore';
import { campaignCedric } from '@/game/campaign';
import { KIND_FIGURE } from '@/game/data/enemies';
import { audio } from '@/lib/audio';
import RiggedFigure, { useIdleFidget } from '../character/RiggedFigure';
import Grounded from '../world/Grounded';
import { figureTurn } from '@/game/facing';

/** what he does as each of his lines is said: how he presents himself, his taunts, the jeer at the jail, the regret, "Oh No!" and
 *  the falling notes after it */
const ACTS: Readonly<Record<string, string>> = {
  c1s03t1a: 'anim_c_angry', c1s03t2b: 'anim_c_pleased', c2s01t2a: 'anim_c_pleased', c2s02t4a: 'anim_c_angry',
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
    <Grounded x={x} z={z} yaw={figureTurn(yaw)}>
      <RiggedFigure config={KIND_FIGURE.cedric} clip={act ?? idle.clip} loop={act ? false : idle.loop} onClipEnd={idle.onClipEnd} />
    </Grounded>
  );
}

export default function CampaignCedric() {
  const destination = useGameStore((s) => s.destination);
  const campaign = useGameStore((s) => s.campaign);
  const stand = campaignCedric(destination, campaign);
  return stand && <Suspense fallback={null}><Cedric x={stand.x} z={stand.z} yaw={stand.yaw} /></Suspense>;
}
