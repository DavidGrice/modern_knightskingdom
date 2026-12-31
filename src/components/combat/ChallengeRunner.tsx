'use client';
// Wave 43 (B6) — ticks the 3 new challenge-ground mechanics (game/
// challengeModes.ts) and renders their few decorative primitives. Renders
// (almost) nothing but logic — a sibling to ArenaSpawner.tsx's own "steps a
// system, mounts a couple of meshes" shape — mounted unconditionally in
// GameWorld.tsx next to it, cheap: each mechanic's rules do nothing the
// instant it isn't the active one.
//
// Visuals are driven imperatively via refs inside useFrame (position/
// visible/color writes), the same convention Enemies.tsx already uses for
// every mob it renders, rather than routing collection/hit state through
// React re-renders — these leaf-module states aren't Zustand, so nothing
// upstream re-renders on their own mutation anyway.
//
// CLN-20 · the RULES of the three mechanics are game/challengeModes.ts's own
// tickGather / tickDefend / tickJoust now. This component keeps what has to be
// a component's: the frame subscription at this mount site, the frame's one
// store snapshot and one clock read, the two Defend values that must die with
// the component (a ref), and the meshes — whose two passes stay in the same
// callback, each straight after the rules whose state it draws.
//
// G-12a · and Richard's voiced challenge, the grounds' main mode now (game/campaign.ts's tickCampaign), last in the
// frame: the minigames — the grounds' Trials — keep this per-destination dispatch unchanged, and one that has just
// ended frees the challenge on the same frame. G-13 · and what Challenge IV has out on its ground — its engines, Cedric's
// tower, Richard's marching soldiers — drawn by CampaignSiege.tsx, mounted here; G-14a · and Challenge V's Cedric, by
// CampaignCedric.tsx (its jail is a piece of the ground's: Buildings.tsx); G-14b · and Challenge VI's jail to be painted,
// and Cedric marched into the player's own, by CampaignMarch.tsx.
import { useRef } from 'react';
import type { Mesh, MeshBasicMaterial } from 'three';
import { useGameStore } from '@/game/store/gameStore';
import { useEnemyStore } from '@/game/combat';
import { playerState } from '@/game/playerState';
import { audio } from '@/lib/audio';
import { wasBarked } from '@/game/barks';
import { campaignMark, tickCampaign, type CampaignDeps } from '@/game/campaign';
import { trialRunning } from '@/game/trials';
import { sendPlotRaider } from '@/game/plotRaiders';
import { destinationGroundY } from '@/game/ground';
import CampaignSiege from './CampaignSiege';
import CampaignCedric from './CampaignCedric';
import CampaignMarch from './CampaignMarch';
import {
  gatherChallengeState, GATHER_TARGET_COUNT,
  DEFEND_SPAWN_INTERVAL_S,
  joustChallengeState, JOUST_RING_COUNT, JOUST_RING_RADIUS,
  tickGather, tickDefend, tickJoust, type ChallengeDeps, type DefendRun,
} from '@/game/challengeModes';
import { gameClock } from '@/game/clock';
import { useWorldFrame } from '../world/useWorldFrame';

/** CLN-20 · what the ticks need from outside game/challengeModes.ts (which
 *  imports neither store, like its sibling rule modules). Built once; each
 *  enemy-store member reads `useEnemyStore.getState()` when it is called, and
 *  `play` is `audio.play` with the default detune, as the calls always were. */
const DEPS: ChallengeDeps = {
  enemies: () => useEnemyStore.getState().enemies,
  send: sendPlotRaider,
  removeByWorld: (world) => useEnemyStore.getState().removeByWorld(world),
  player: playerState,
  play: (name, volume) => audio.play(name, volume),
};

/** G-12a · what the challenge needs from outside game/campaign.ts: the voice channel is the audio manager's own */
const CAMPAIGN_DEPS: CampaignDeps = {
  player: playerState,
  voice: audio,
  heard: wasBarked,
  trialRunning,
};

export default function ChallengeRunner() {
  const gatherRefs = useRef<(Mesh | null)[]>([]);
  const joustRefs = useRef<(Mesh | null)[]>([]);
  const markRef = useRef<Mesh>(null);
  // the Defend wave countdown and its "was active last frame" edge detector:
  // here, not in challengeModes.ts, so that a remount starts them afresh
  const defendRun = useRef<DefendRun>({ spawnTimer: DEFEND_SPAWN_INTERVAL_S, wasActive: false });

  useWorldFrame((_, dt) => {
    const st = useGameStore.getState();
    const now = gameClock.now();

    // -------------------------------------------------------------------
    // Gather Race
    const g = gatherChallengeState;
    tickGather(st, now, DEPS);
    for (let i = 0; i < GATHER_TARGET_COUNT; i++) {
      const mesh = gatherRefs.current[i];
      if (!mesh) continue;
      const p = g.points[i];
      const visible = g.active && !!p && !p.collected;
      mesh.visible = visible;
      if (visible && p) mesh.position.set(p.x, destinationGroundY(p.x, p.z) + 0.6, p.z);
    }

    // -------------------------------------------------------------------
    // Defend the Plot
    tickDefend(defendRun.current, st, dt, now, DEPS);

    // -------------------------------------------------------------------
    // The ring race
    const j = joustChallengeState;
    tickJoust(st, now, DEPS);
    for (let i = 0; i < JOUST_RING_COUNT; i++) {
      const mesh = joustRefs.current[i];
      if (!mesh) continue;
      const ring = j.rings[i];
      const visible = j.active && !!ring;
      mesh.visible = visible;
      if (visible && ring) {
        // upright, as high as it is wide, for whoever rides through it
        mesh.position.set(ring.x, destinationGroundY(ring.x, ring.z) + JOUST_RING_RADIUS, ring.z);
        mesh.rotation.y = ring.turn;
        const mat = mesh.material as MeshBasicMaterial;
        mat.color.set(i === j.ringIndex ? '#ffcf4d' : i < j.ringIndex ? '#5fae52' : '#8a5a2c');
      }
    }

    // -------------------------------------------------------------------
    // Richard's challenge — and G-12b's ring on the site its step marks for a piece (the original's flashing
    // target), pulsing, on the ground there: up on the raised platform for Challenge III's cannon
    tickCampaign(st, CAMPAIGN_DEPS);
    const mark = campaignMark(st.destination, st.campaign, st.buildings);
    const ring = markRef.current;
    if (ring) {
      ring.visible = !!mark;
      if (mark) {
        ring.position.set(mark.x, destinationGroundY(mark.x, mark.z) + 0.15, mark.z);
        ring.scale.setScalar(mark.r);
        (ring.material as MeshBasicMaterial).opacity = 0.55 + 0.35 * Math.sin(now / 180);
      }
    }
  });

  return (
    <group>
      {Array.from({ length: GATHER_TARGET_COUNT }).map((_, i) => (
        <mesh key={`gather${i}`} ref={(el) => { gatherRefs.current[i] = el; }} visible={false}>
          <torusGeometry args={[0.6, 0.18, 8, 20]} />
          <meshBasicMaterial color="#5fd6ff" toneMapped={false} />
        </mesh>
      ))}
      <mesh ref={markRef} visible={false} rotation-x={Math.PI / 2}>
        <torusGeometry args={[1, 0.06, 8, 48]} />
        <meshBasicMaterial color="#ffcf4d" transparent toneMapped={false} />
      </mesh>
      {Array.from({ length: JOUST_RING_COUNT }).map((_, i) => (
        <mesh key={`joust${i}`} ref={(el) => { joustRefs.current[i] = el; }} visible={false}>
          <torusGeometry args={[JOUST_RING_RADIUS, 0.2, 8, 24]} />
          <meshBasicMaterial color="#8a5a2c" toneMapped={false} />
        </mesh>
      ))}
      <CampaignSiege />
      <CampaignCedric />
      <CampaignMarch />
    </group>
  );
}
