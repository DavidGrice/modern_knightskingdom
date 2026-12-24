'use client';
// The royal court: every NPC idles on the original rest pose and answers a
// conversation with a wave (regal for royals). Phase 15's day/night schedule —
// a court member drifting to a gathering point outside the Keep at night — is
// gone (G-12a, OD-17): it walked only an NPC with a reveal quest and no world,
// and there never was one. The King and the Queen keep court hours instead
// (NpcDef.courtHours); everyone stands where data/cast/presence.ts's castIn puts
// him, which is a challenge ground while Richard's challenge runs there.
import { Suspense, useMemo, useRef, useState } from 'react';
import { createPortal } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '@/game/store/gameStore';
import RiggedFigure from '../character/RiggedFigure';
import { HeldSword, ResourceProp } from '../character/Equipment';
import type { RiggedMinifig } from '@/lib/minifigRig';
import type { ItemId } from '@/game/types';
import { NPC_BY_ID, castIn, isCourtHours, isNpcPresent, type NpcDef } from '@/game/data/npcs';
import { worldEnv } from '@/game/env';
import { registerNpcMob } from '@/game/npcMobs';
import { destinationGroundY, homeGroundY } from './TemplateWorld';
import { agentManager } from '@/ai/core/AgentManager';
import { driveIntent, MOVE_CLIPS, strollClip } from '@/ai/core/intentDrive';
import { SCOPED_DESTINATIONS, type WorldDestination } from '@/game/data/worlds';
import { useWorldFrame } from './useWorldFrame';

// origin-offset for an instance rendered inside DestinationScope.tsx's own
// group (already translated by dest.origin) — the default export below
// passes nothing and keeps every non-scoped destination's absolute-position
// behavior byte-for-byte. See §2 of the Stage 1 plan: every OTHER value in
// this file (destinationGroundY's x/z args, mob.x/mob.z, agent.position) stays
// absolute — only the final g.position.set(...)/JSX position write is local.
const ZERO_OFFSET = { x: 0, z: 0 };

/** G-14b · King Leo knights a player with the original's own gesture for a sword drawn: he reaches behind him for it, his
 *  hand there `DRAWN` seconds in, and brings it round; then he congratulates him, with a leap, the sword still in hand. The
 *  clip has a track for the sword, and his figure brings none: he knighted him with an empty hand */
const KNIGHTS = 'anim_r_gesturepullsword';
const CONGRATULATES = 'anim_r_congratulate';
const DRAWN = 0.6;

function CourtNpc({ def, originOffset = ZERO_OFFSET }: { def: NpcDef; originOffset?: { x: number; z: number } }) {
  const greetSeq = useGameStore((s) => s.npcGreetSeq);
  const greetId = useGameStore((s) => s.npcGreetId);
  const greetClip = useGameStore((s) => s.npcGreetClip);
  const seen = useRef(0);
  const [clip, setClip] = useState('anim_r_restpose');
  const clipRef = useRef(clip);
  clipRef.current = clip;
  const [loop, setLoop] = useState(true);
  const [rig, setRig] = useState<RiggedMinifig | null>(null);
  // mirrors agent.bb.carrying every frame — see Villagers.tsx's identical
  // pattern (iteration 3.5) for why this needs its own render-visible copy
  // rather than reading the useFrame-local `agent` from the JSX below
  const [carrying, setCarrying] = useState<{ resource: ItemId; amount: number } | null>(null);
  const [sword, setSword] = useState(false);
  const reaching = useRef(0);
  const group = useRef<THREE.Group>(null);
  const pos = useRef(new THREE.Vector3(def.x, 0, def.z));
  const yaw = useRef(def.yaw);
  // G-12a · the record is the NPC's for the session, and he may stand somewhere else now than where it was made (the
  // King at a challenge ground, his record from his castle): it starts here, where he is drawn, so a "Talk to" check
  // made before his first frame is not made at his old place
  const mob = useMemo(() => Object.assign(registerNpcMob(def.id, def.x, def.z), { x: def.x, z: def.z }), [def.id, def.x, def.z]);
  // The ground under a spot in this NPC's own realm: a destination's resident
  // stands on that destination's baked terrain, a home NPC on the homestead's.
  // Every branch below grounds its figure through this one rule. A held
  // animation and a turn used homeGroundY alone, which is 0 anywhere away
  // from home, so at every destination whose ground is not at 0 the court
  // dropped under its own hill for as long as an idle fidget or a turn to
  // the player lasted.
  const groundY = (x: number, z: number) => (def.world ? destinationGroundY(x, z) : homeGroundY(x, z));

  useWorldFrame((_, dt) => {
    if (greetSeq !== seen.current) {
      seen.current = greetSeq;
      if (greetId === def.id) {
        setClip(greetClip ?? (def.id === 'king' || def.id === 'queen' ? 'anim_r_regalwave' : 'anim_r_greet1'));
      }
    }
    const g = group.current;
    if (!g) return;
    // Wave 53 (E5) · King Leo/Queen Leonora only (`def.courtHours`): the
    // court holds by day, not at night. A per-frame `g.visible` toggle here
    // — not a change to the `revealed` array either default export or
    // DestinationCourtNpcs computes at render time — because `worldEnv.time`
    // is a plain mutable value nothing subscribes to (game/env.ts's own
    // header): those two arrays only ever recompute when completedQuests/
    // destination/villagers changes, none of which fire as the clock ticks
    // through dawn/dusk. Gating here, in the one place this component
    // already runs every real frame, is what makes the court actually
    // appear/disappear on schedule instead of only refreshing on an
    // unrelated event hours later (or never). See NpcDef.courtHours' own doc
    // for why the court hides at night rather than walking anywhere.
    if (def.courtHours && !isCourtHours(worldEnv.time)) {
      g.visible = false;
      return;
    }
    g.visible = true;
    mob.clip = clipRef.current;

    // An Agent whose intent drives a figure takes the frame (Phase 3,
    // iteration 3.4; the rule itself is ai/core/intentDrive.ts, shared with
    // Villagers.tsx and Companion.tsx), checked FIRST, before the figure is
    // stood at its own place below. Since 2026-08-03 every revealed NPC has
    // one (ai/sync/courtSync.ts).
    const agent = def.receiving ? undefined : agentManager.get(def.id);
    const intent = agent?.intent;
    // Phase 3, iteration 3.5 — resynced unconditionally, same reasoning as
    // Villagers.tsx: covers both entering AND leaving a PLAY_ANIM intent in
    // one place, rather than only when one takes the frame below. Outside
    // PLAY_ANIM, `loop` keeps exactly this file's original clip-derived rule
    // (walk/restpose loop, anything else — greet waves, a future PLAY_ANIM
    // one-shot — plays once), just moved from an inline JSX expression into
    // a synced field so intent.loop can override it.
    const wantLoop = agent && intent && intent.type === 'PLAY_ANIM' ? intent.loop : MOVE_CLIPS.has(clipRef.current);
    if (loop !== wantLoop) setLoop(wantLoop);
    const wantCarrying = agent?.bb.carrying ?? null;
    if (carrying !== wantCarrying) setCarrying(wantCarrying);
    const driving = driveIntent(agent, dt);
    if (agent && driving) {
      // The figure stands where the Agent is — Locomotion has just moved or
      // turned it; a PLAY_ANIM holds it — with no offset on g.rotation.y:
      // §3.2's rig-offset note is explicit that Npc.tsx keeps none, unlike
      // Villagers.tsx's +Math.PI, so Locomotion's universal agent.yaw is
      // applied as-is.
      //
      // Of the three kinds of intent only two reach a court NPC today: the
      // held animation (an idle fidget) and the turn (to the player). No
      // movement intent does — every court NPC's Agent is a 'court' one
      // (courtSync.ts), which has no movement. A move is grounded through
      // groundY like the others all the same: those two were once given
      // homeGroundY on this
      // very reasoning, and it stopped holding for them on 2026-08-03, when
      // every revealed NPC — destination residents included — got a 'court'
      // Agent that fidgets and faces the player.
      const loc = pos.current;
      loc.x = agent.position.x;
      loc.z = agent.position.z;
      yaw.current = agent.yaw;
      g.position.set(loc.x - originOffset.x, groundY(loc.x, loc.z), loc.z - originOffset.z);
      g.rotation.y = yaw.current;
      mob.x = loc.x;
      mob.z = loc.z;
      const wantClip = strollClip(driving, agent, clipRef.current);
      if (clipRef.current !== wantClip) setClip(wantClip);
      return;
    }

    // residents stand on their bake's real terrain (these hillside scenes
    // vary meters in relief); a home NPC now reads the homestead's own
    // terrain regions the same way (Wave 31 — previously a hardcoded 0).
    // groundY(def.x, def.z) stays the full ABSOLUTE value — see this
    // file's own ZERO_OFFSET comment — only the final position.set write
    // below is shifted into this group's local (origin-offset) space.
    g.position.set(def.x - originOffset.x, groundY(def.x, def.z), def.z - originOffset.z);
    if (def.receiving) {
      g.rotation.y = yaw.current = def.yaw;
      reaching.current = clipRef.current === KNIGHTS ? reaching.current + Math.min(dt, 0.06) : 0; // (the animator's own step)
      const drawn = reaching.current > DRAWN || clipRef.current === CONGRATULATES;
      if (drawn !== sword) setSword(drawn);
    }
    mob.x = def.x; mob.z = def.z;
  });

  return (
    <group ref={group} position={[def.x - originOffset.x, 0, def.z - originOffset.z]} rotation-y={def.yaw}>
      <RiggedFigure
        config={def.config}
        height={def.id === 'king' ? 1.85 : 1.75}
        // court NPCs keep their molded regalia/arms — the crown, the goblet,
        // Richard's spear are part of who they are. The village folk do not:
        // see NpcDef.keepProps for why that also fixed their rigs.
        keepProps={def.keepProps !== false}
        // Bugfix (2026-08-19): every NpcDef here is a real, interactive,
        // quest-giving court member (lines/sideQuests are mandatory fields —
        // see NpcDef) — never cull one out of view for a performance
        // optimization meant for ambient crowds. See RiggedFigure's own doc
        // comment on `lodExempt`.
        lodExempt
        clip={clip}
        loop={loop}
        onClipEnd={() => setClip('anim_r_restpose')}
        onReady={setRig}
      />
      {rig && carrying && createPortal(<ResourceProp resource={carrying.resource} />, rig.joints.rightarm)}
      {rig && def.receiving && createPortal(<group visible={sword}><HeldSword tier="crested" /></group>, rig.joints.rightarm)}
    </group>
  );
}

/** G-14b · whether the King receives the player now: while a ceremony is held before him — and after it, until the player
 *  leaves, if he would not be there but for it (by night, or with a player he has not received yet): undrawn as it ended, he
 *  vanished in front of the man he had just knighted */
function useAudience(completedQuests: string[]): boolean {
  const held = useGameStore((s) => !!s.ceremony);
  const destination = useGameStore((s) => s.destination);
  const at = useRef<string | null>(null);
  if (held) at.current = destination;
  else if (at.current !== destination) at.current = null;
  return held || (at.current !== null && !isNpcPresent(NPC_BY_ID.king, completedQuests, worldEnv.time));
}

export default function Npc() {
  const completedQuests = useGameStore((s) => s.completedQuests);
  const destination = useGameStore((s) => s.destination);
  const villagers = useGameStore((s) => s.villagers);
  // Phase 20 (Kingdom of Instances): an NPC renders only in the place they
  // reside — homestead NPCs when home, instance residents when visiting
  // their world. (Their far-away coordinates would already fail every
  // interact-distance check, so this is presence, not just interactability.)
  // Alric & Beda (2026-07-20): once recruited onto the roster (their
  // Villager id matches their NpcDef id), they're a real villager now —
  // Villagers.tsx renders them, not this static flavor figure.
  // Stage 1 (2026-08-20): SCOPED_DESTINATIONS' own court NPCs now render
  // through DestinationCourtNpcs below instead, so this stops double-
  // rendering them — every other world (including "no destination" = home)
  // is completely unaffected, since SCOPED_DESTINATIONS never contains null.
  // G-12a · castIn: who stands here now (the court moved to a challenge
  // ground while Richard's challenge runs there — a scoped one, so drawn by
  // DestinationCourtNpcs below).
  const campaign = useGameStore((s) => s.campaign);
  const audience = useAudience(completedQuests);
  const revealed = castIn(destination, completedQuests, campaign, audience).filter(
    (n) => !villagers.some((v) => v.id === n.id) && !SCOPED_DESTINATIONS.has(n.world ?? ''),
  );
  return (
    <Suspense fallback={null}>
      {revealed.map((n) => (
        <CourtNpc key={n.id} def={n} />
      ))}
    </Suspense>
  );
}

/** Stage 1 (scene-isolation rearchitecture, 2026-08-20) · same revealed-NPC
 *  filter as the default export above, restricted to one SCOPED_DESTINATIONS
 *  member and rendered with `dest.origin` subtracted at the final position
 *  write in each — meant to be mounted inside DestinationScope.tsx's own
 *  origin-offset <group>, so the same absolute stored `def.x`/`def.z` lands
 *  in the right local spot. `villagers` exclusion kept even though no
 *  villager currently has `world: dest.id` (Villagers.tsx has nothing to
 *  move for Stage 1 — confirmed empty, not assumed) — the same future-proof
 *  reasoning as npcs.ts's Alric/Beda recruitment carve-out in the default
 *  export. */
export function DestinationCourtNpcs({ dest }: { dest: WorldDestination }) {
  const completedQuests = useGameStore((s) => s.completedQuests);
  const villagers = useGameStore((s) => s.villagers);
  const campaign = useGameStore((s) => s.campaign);
  const audience = useAudience(completedQuests);
  const revealed = castIn(dest.id, completedQuests, campaign, audience).filter((n) => !villagers.some((v) => v.id === n.id));
  return (
    <Suspense fallback={null}>
      {revealed.map((n) => (
        <CourtNpc key={n.id} def={n} originOffset={dest.origin} />
      ))}
    </Suspense>
  );
}
