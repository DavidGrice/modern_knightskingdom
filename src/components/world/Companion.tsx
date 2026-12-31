'use client';
// Wave 25 — Tam, the companion squire: a real, Agent-driven figure once
// recruited (game/store's companionRecruited), following the SAME "renders
// everywhere, unconditionally" convention MountedHorse.tsx/Wildlife.tsx's
// tamed falcon already established — checked live, not assumed: GameWorld.tsx
// mounts both with no `!destination` guard, unlike Terrain/Merchant/Road/
// StarterVillage, which are all explicitly home-only-gated at the same
// call site. See this file's own mount site in GameWorld.tsx.
//
// Movement and animation follow his Agent's intent by the rule Npc.tsx's
// CourtNpc and Villagers.tsx go by (ai/core/intentDrive.ts), trimmed to what
// Tam actually needs: he has no post of his own to stand at when idle, and
// before recruitment this component renders nothing at all (the
// `if (!recruited) return null` below).
//
// What he wears and holds is what `st.companion` says, drawn as a defender's is (character/LoadoutGear.tsx). Without a
// loadout of his own he carries sword and shield, where a defender without one stands empty-handed.
//
// HP — `companionMaxHp(level, gear)` (game/companion.ts) is recomputed every
// frame here (the one place that owns Tam's live level/gear) and re-applied
// to his `CompanionCombatState.maxHp`, same live-readout pattern
// Villagers.tsx uses for `villagerGearHpBonus`: `registerCompanionCombat`
// only SEEDS the record on first creation, so a level-up or a gear change
// mid-session needs this explicit re-apply, clamping `hp` down only when the
// new ceiling is now lower (never a free heal).
import { useRef, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '@/game/store/gameStore';
import RiggedFigure from '../character/RiggedFigure';
import LoadoutGear from '../character/LoadoutGear';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { agentManager } from '@/ai/core/AgentManager';
import { driveIntent, MOVE_CLIPS, strollClip } from '@/ai/core/intentDrive';
import { weaponOf, wielded } from '@/game/crafting/allies';
import { TAM } from '@/game/crafting/pieces';
import { COMPANION_ID, TAM_CONFIG } from '@/game/data/companion';
import { companionMaxHp, registerCompanionCombat } from '@/game/companion';
import { applyDownedGate } from '@/game/actorDowned';
import { attackClip, instantSwing, loadoutArms } from '@/game/combat/fightClips';
import { COMBAT } from '@/ai/config';
import { footing, type OnFoot } from '@/game/walking';
import { figureTurn } from '@/game/facing';
import { useWorldFrame } from './useWorldFrame';

export default function Companion() {
  const recruited = useGameStore((s) => s.companionRecruited);
  const companion = useGameStore((s) => s.companion);
  const weapon = useGameStore((s) => weaponOf(s.pieces, TAM, s.companion.loadout));
  const [clip, setClip] = useState('anim_r_restpose');
  const clipRef = useRef(clip);
  clipRef.current = clip;
  const [loop, setLoop] = useState(true);
  const [rig, setRig] = useState<RiggedMinifig | null>(null);
  const group = useRef<THREE.Group>(null);
  const feet = useRef<OnFoot>({ x: 0, z: 0 });

  useWorldFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const agent = agentManager.get(COMPANION_ID);
    if (!agent) return;
    // lazily creates Tam's combat record on the first frame he's actually
    // rendered — same "register on the render component that owns this
    // entity" convention Villagers.tsx's own useMemo(() =>
    // registerVillagerCombat(...)) uses, just a plain per-frame idempotent
    // read here since this component (unlike a per-villager VillagerFigure)
    // stays mounted across recruitment rather than mounting fresh at it.
    const maxHp = companionMaxHp(companion.level, companion.gear);
    const ccs = registerCompanionCombat(COMPANION_ID, maxHp);
    // Wave 54 (E2) — re-applied every frame (see this file's own header):
    // registration above only seeds maxHp on first creation, so a level-up
    // or a gear change mid-session needs its own live update, clamping hp
    // down only if the new ceiling is now lower than current health.
    ccs.maxHp = maxHp;
    if (ccs.hp > ccs.maxHp) ccs.hp = ccs.maxHp;

    // Wave 25 verification fix — downed (game/actorDowned.ts): hidden and
    // frozen in place until the recovery time, the same gate Villagers.tsx
    // and Defenders.tsx go through. This component is the one place Tam's
    // rig is ever driven, so — unlike a roster villager/defender, each with
    // its own render component — there was previously no reader anywhere that
    // ever put `ccs.state` back to 'ok': he stayed frozen in 'downed' for the
    // rest of the session the first time he lost a real fight. Checked before
    // the Agent's intent is acted on below, same as both of those files check
    // it before any of their own movement/attack logic.
    if (applyDownedGate(ccs, g)) return;

    const intent = agent.intent;
    const wantLoop = intent && intent.type === 'PLAY_ANIM' ? intent.loop : MOVE_CLIPS.has(clipRef.current);
    if (loop !== wantLoop) setLoop(wantLoop);

    // The Agent's intent takes the frame (ai/core/intentDrive.ts, the rule
    // Npc.tsx's CourtNpc and Villagers.tsx go by): a move or a turn steps
    // him, a held animation leaves him where he stands. `false`: he does not
    // follow a MOVE_TO_ANCHOR — nothing hands him one — and holds still.
    const driving = driveIntent(agent, dt, false);
    // Tam is drawn where his Agent is, intent or no intent. With none — a
    // brief no-winner reasoner tick (both follow_leader and assist_leader
    // gated off, e.g. while downed) or the one frame before
    // companionSync.ts's own spawn call has run — that holds his last
    // position and animation rather than snapping anywhere, the same "no
    // winner leaves a clean, stationary signal" contract Reasoner.ts's own
    // runReasoner documents.
    const { x, z } = agent.position;
    g.position.set(x, footing(agent.region, Object.assign(feet.current, { x, z }), dt), z);
    g.rotation.y = figureTurn(agent.yaw);
    if (driving) {
      const wantClip = strollClip(driving, agent, clipRef.current);
      if (clipRef.current !== wantClip) setClip(wantClip);
    }
  });

  if (!recruited) return null;

  // Wave 54 (E2) — see this file's own header for the disclosed
  // `?? 'sword_shield'` fallback quirk. Everything else about his gear is a
  // defender's, less the two things Tam is never drawn with: a crossbow (he
  // fights hand to hand) and a carrier (he hauls nothing).
  const loadout = companion.loadout ?? 'sword_shield';
  // G-10 · his swing (ai/actions/assistLeader.ts picks its clip by the same loadout): his blow lands as the swing starts
  // (ai/actions/meleeEngage.ts), so it plays from its hit, fitted to the first half of his cooldown that the clip has
  // to itself before his guard comes back up
  const swing = instantSwing(attackClip(loadoutArms(loadout, false)), COMBAT.engageCompanion.swingSeconds * 0.5 * (weapon ? wielded(weapon).pace : 1));

  return (
    <group ref={group}>
      <RiggedFigure
        config={TAM_CONFIG}
        clip={clip}
        loop={loop}
        timeScale={clip === swing.clip ? swing.timeScale : 1}
        from={clip === swing.clip ? swing.from : 0}
        onClipEnd={() => setClip('anim_r_restpose')}
        onReady={setRig}
      />
      <LoadoutGear rig={rig} who={TAM} loadout={loadout} tier={companion.loadoutTier} gear={companion.gear} crossbow={false} carrier={false} />
    </group>
  );
}
