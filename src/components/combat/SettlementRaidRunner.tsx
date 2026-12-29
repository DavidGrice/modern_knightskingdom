'use client';
// Wave 47 (B5) — ticks game/settlementRaid.ts's rival-raid mechanic: real
// hostiles spawn (worldOverride-scoped to the settlement, exactly like
// ChallengeRunner.tsx's own Defend the Plot per combat.ts's EnemyData.world
// doctrine) and close on the settlement's own claimed plot
// (claimedWorlds[destId]). "Defending" is the same proximity check Defend
// the Plot already proved out: any live raider within
// SETTLEMENT_RAID_PROXIMITY_RADIUS of the claim chips its HP pool, and the
// player's own melee/ranged combat against those raiders is what keeps it
// standing. Mounted unconditionally in GameWorld.tsx right after
// <ChallengeRunner />, same "cheap, early-returns" reasoning — renders
// nothing, and the tick returns early the instant no raid is
// possible/active.
//
// CLN-20 · the trigger and the fight are game/settlementRaid.ts's own
// tickSettlementRaid now. What stays here is what has to be a component's:
// the frame subscription at this mount site, the frame's one store snapshot
// and the two values that must die with the component (a ref): the wave
// countdown and the "was active last frame" edge detector.
import { useRef } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import { useEnemyStore } from '@/game/combat';
import {
  abandonSettlementRaid, tickSettlementRaid, SETTLEMENT_RAID_SPAWN_INTERVAL_S, type SettlementRaidRun,
} from '@/game/settlementRaid';
import { sendPlotRaider } from '@/game/plotRaiders';
import type { WaveDeps } from '@/game/waveDefense';
import { gameClock } from '@/game/clock';
import { onKnockOut } from '@/game/knockOutHooks';
import { useWorldFrame } from '../world/useWorldFrame';

/** CLN-20 · the enemy store as tickSettlementRaid uses it. Built once; each
 *  member reads `useEnemyStore.getState()` when it is called
 *  (game/settlementRaid.ts cannot import the enemy store itself: the game
 *  store imports settlementRaid.ts). */
const DEPS: WaveDeps = {
  // (a robber of the open road who is there too is none of its raiders: EnemyData.who)
  enemies: () => useEnemyStore.getState().enemies.filter((e) => !e.who),
  send: sendPlotRaider,
  removeByWorld: (world) => useEnemyStore.setState((s) => ({ enemies: s.enemies.filter((e) => e.world !== world || !!e.who) })),
};

// a raid he is knocked out in is over with the fight, and not on the day after (combat/playerDamage.ts runs this before the
// dawn he wakes to)
onKnockOut(() => abandonSettlementRaid(useGameStore.getState(), DEPS));

export default function SettlementRaidRunner() {
  const run = useRef<SettlementRaidRun>({ spawnTimer: SETTLEMENT_RAID_SPAWN_INTERVAL_S, wasActive: false });

  useWorldFrame((_, dt) => tickSettlementRaid(run.current, useGameStore.getState(), dt, gameClock.now(), DEPS));

  return null;
}
