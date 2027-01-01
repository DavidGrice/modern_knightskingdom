'use client';
// Cedric the Bull's forest camp: a discoverable, gated location that becomes
// the game's capstone boss encounter. Grounded in the original game's own
// dialogue, not invented — King Leo: "Cedric still lives in the woods", a
// later challenge has him "up to something" with sawing sounds (an
// attack tower, the siege tower that stands beside him), and the campaign's ending line is
// "we'll soon have Cedric safely behind bars." Revealed after Knight's Arms
// (see CEDRIC_REVEAL_QUEST); the fight itself is handled by the enemies' AI
// (game/enemyAi/, kind 'cedric') and gameStore's markCedricDefeated — what stands about in the camp, and the bars, are in
// game/scenery.ts's list, and this component is who is there: his horses, and the idle boss / jailed-after-defeat
// figures. G-09 · and Cedric's introduction, hailed at a player who comes up to the camp while he stands there (barks.ts's
// nearCamp). The jailed Cedric has no bark: none of the lines the manifest gives to barks fits a man behind bars.
import { Suspense, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGameStore } from '@/game/store/gameStore';
import { useEnemyStore } from '@/game/combat';
import { KIND_FIGURE } from '@/game/data/enemies';
import { CEDRIC_CAMP, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD } from '@/game/data/world';
import { isGathering } from '@/game/war';
import { playerState } from '@/game/playerState';
import { turnOf } from '@/game/data/worlds';
import { CAMP_HAIL, nearCamp } from '@/game/barks';
import { figureTurn, NORTH } from '@/game/facing';
import Grounded from './Grounded';
import PropModel from './PropModel';
import RiggedFigure, { useIdleFidget } from '../character/RiggedFigure';

export default function CedricCamp() {
  const completedQuests = useGameStore((s) => s.completedQuests);
  const defeatedCedric = useGameStore((s) => s.defeatedCedric);
  const destination = useGameStore((s) => s.destination);
  const cedricAlive = useEnemyStore((s) => s.enemies.some((e) => e.kind === 'cedric'));
  const isAway = useGameStore((s) => isGathering(s));
  const revealed = completedQuests.includes(CEDRIC_REVEAL_QUEST);
  // Phase 20: the camp pitches at the foot of The Rival Castle — mounted
  // only while visiting
  const hailed = useRef(false);
  useFrame(() => {
    const standing = revealed && destination === CEDRIC_WORLD && !defeatedCedric && !cedricAlive && !isAway;
    nearCamp(hailed, standing && Math.hypot(playerState.x - CEDRIC_CAMP.x, playerState.z - CEDRIC_CAMP.z) < CAMP_HAIL);
  });
  // drives the idle boss AND the jailed-after-defeat figure below with a
  // local ambient idle-clip cycle rather than a permanent frozen restpose —
  // his enemy figure (EnemyFigure.tsx, its clip chosen by game/enemyAi/step.ts) already owns his real *fight* animation once combat starts,
  // this is only his pre/post-fight idle pose. The two JSX blocks below are
  // mutually exclusive (alive XOR defeated), so one hook instance safely
  // drives whichever figure is actually mounted.
  const idle = useIdleFidget();

  if (!revealed || destination !== CEDRIC_WORLD) return null;

  return (
    <Grounded x={CEDRIC_CAMP.x} z={CEDRIC_CAMP.z} yaw={turnOf(CEDRIC_WORLD)}>
      {/* his chargers. The rig lab tags these two `traits.mount.faction:
          'cedric'` — red saddle and red face-mask barding — so they belong
          tethered at the Bull's camp, not grazing in the player's meadow. */}
      <Suspense fallback={null}>
        <PropModel url="/assets/props/lab/l7339231.glb" position={[-4.6, 0, 3.2]} yaw={0.7} />
        <PropModel url="/assets/props/lab/l7339232.glb" position={[-6.2, 0, 1.4]} yaw={1.2} />
      </Suspense>
      {!defeatedCedric && !cedricAlive && !isAway && (
        <Suspense fallback={null}>
          <group rotation-y={figureTurn(NORTH)}>
            <RiggedFigure config={KIND_FIGURE.cedric} clip={idle.clip} loop={idle.loop} onClipEnd={idle.onClipEnd} />
          </group>
        </Suspense>
      )}
      {/* the man who "we'll soon have safely behind bars" */}
      {defeatedCedric && (
        <Suspense fallback={null}>
          <group position={[0, 0, 2.5]} rotation-y={figureTurn(NORTH)}>
            <RiggedFigure config={KIND_FIGURE.cedric} clip={idle.clip} loop={idle.loop} onClipEnd={idle.onClipEnd} />
          </group>
        </Suspense>
      )}
    </Grounded>
  );
}
