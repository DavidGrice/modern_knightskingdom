'use client';
// The villagers of the world the player is in, as drawn. What they do is decided elsewhere: by their Agent (src/ai)
// where it has something for them, and otherwise by their own routine (game/villagerRoutine.ts). Defenders are drawn by
// Defenders.tsx, which fights for them too.
import { useMemo, useRef, useState } from 'react';
import { createPortal } from '@react-three/fiber';
import * as THREE from 'three';
import { agentManager } from '@/ai/core/AgentManager';
import { DRINKS } from '@/ai/actions/eatSupper';
import { driveIntent, gaitClip } from '@/ai/core/intentDrive';
import { holdBack } from '@/ai/core/Locomotion';
import { applyDownedGate } from '@/game/actorDowned';
import { villagerConfig } from '@/game/data/villagerLooks';
import { villagerHomeSpot } from '@/game/data/villagers';
import { lyingIn } from '@/game/beds';
import { figureTurn, NORTH, yawTo } from '@/game/facing';
import { getMountedRegion } from '@/game/ground';
import { standingIn } from '@/game/indoors';
import { playerState } from '@/game/playerState';
import { inTalkWith, stepVillageTalk } from '@/game/villageTalk';
import { stepVoices } from '@/game/villageVoices';
import { footing } from '@/game/walking';
import { useGameStore } from '@/game/store/gameStore';
import { inWorld, type FigureLook, type ItemId, type Villager } from '@/game/types';
import { registerVillagerCombat, VILLAGER_MAX_HP, villagerGearHpBonus } from '@/game/villagerCombat';
import type { Seat } from '@/game/seats';
import { registerVillagerMob, type VillagerMob } from '@/game/villagerMobs';
import { newWalker, routine, type Walker } from '@/game/villagerRoutine';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { ASLEEP, type Stance, ON_A_SEAT, UNDER_THE_SEAT } from '@/lib/rig/stances';
import { wrapAngle } from '@/lib/math';
import { ResourceProp, Supper } from '../character/gear/carried';
import LoadoutGear from '../character/LoadoutGear';
import RiggedFigure from '../character/RiggedFigure';
import { useGroundVersion } from './useGround';
import { useWorldFrame } from './useWorldFrame';

const AT_REST = 'anim_r_restpose';
/** how fast they turn to somebody who talks to them, and back again: so much of what is left of it in a second */
const TURNS = 6;
/** how fast they sit down and get up: so much of the way in a second */
const SITS_DOWN = 2;

const to = new THREE.Vector3();
/** The figure of somebody who sits down on a seat, or gets up from it: so much (`down`) of the way to it from where they stand. */
function onSeat(g: THREE.Group, { x, y, z, yaw }: Seat, down: number): void {
  const part = down * down * (3 - 2 * down);
  g.position.lerp(to.set(x, y - UNDER_THE_SEAT, z), part);
  g.rotation.y += wrapAngle(figureTurn(yaw) - g.rotation.y) * part;
}

/** The figure of somebody who lies in their bed, or is in a house (`askew`: and has not turned back yet from a talk there).
 *  One sees them there only if one has come in as well. Returns the seat they have in that room, if it is one. */
function atRest(g: THREE.Group, id: string, { abed, indoors }: VillagerMob, askew: number): Seat | null {
  const { buildings, interior } = useGameStore.getState(), house = indoors && buildings.find((b) => b.id === indoors);
  g.visible = !indoors || interior === indoors;
  if (!g.visible) return null;
  const bed = abed && buildings.find((b) => b.id === abed);
  if (bed) {
    const { x, y, z, turn } = lyingIn(bed);
    g.position.set(x, y, z);
    g.rotation.set(-Math.PI / 2, turn, 0);
    return null;
  }
  if (house) {
    const spot = standingIn(house, id);
    g.visible = !!spot;
    if (spot) g.position.set(spot.x, 0, spot.z);
    g.rotation.y = figureTurn(NORTH) + askew;
    if (spot?.seat) return spot.seat;
  }
  return null;
}

/** Somebody as the player comes to where they live: where they have got to meanwhile, which their Agent knows (AiRuntime has put it
 *  right in this very frame, if their plot was brought in), and at their home if nobody has been there yet. */
function setsOut(v: Villager, home: { x: number; z: number }): Walker {
  const agent = agentManager.get(v.id), walker = newWalker(v, home);
  return agent?.archetype === 'villager' && agent.region === walker.region
    ? { ...walker, x: agent.position.x, z: agent.position.z, yaw: agent.yaw } : walker;
}

function VillagerFigure({ villager }: { villager: Villager }) {
  const group = useRef<THREE.Group>(null);
  const [clip, setClip] = useState(AT_REST);
  const [loop, setLoop] = useState(true);
  const [stance, setStance] = useState<Stance | null>(null);
  const [rig, setRig] = useState<RiggedMinifig | null>(null);
  // what the Agent carries, as the figure last drew it: the frame below keeps it up to date
  const [carrying, setCarrying] = useState<{ resource: ItemId; amount: number } | null>(null);

  // their own look, told by their id, with whatever the player has changed of it
  const config: FigureLook = useMemo(() => villagerConfig(villager), [villager]);

  const claimedWorlds = useGameStore((s) => s.claimedWorlds);
  const home = useMemo(
    () => villagerHomeSpot(villager.id, villager.world, claimedWorlds),
    [villager.id, villager.world, claimedWorlds],
  );
  const own = useRef<Walker>(null);
  // how far they are turned from the way they look at whatever they are at, since somebody spoke to them
  const askew = useRef(0);
  // the seat they are on, and how far they have sat down on it, from 0 to 1; in a room (`within`) they are there or they are not
  const seated = useRef<{ on: Seat; down: number; within: boolean } | null>(null);
  const mob = useMemo(() => registerVillagerMob(villager.id, home.x, home.z), [villager.id, home]);
  // Wave 21 — an ordinary villager's own combat state (HP/downed), the same
  // shape Defenders.tsx's `registerDefender` gives a sworn defender. Idempotent
  // like that call: `ai/actions/engageThreatVillager.ts`'s own reasoner
  // considerations also call this (so a not-currently-rendered villager's
  // state still exists), and both call sites racing to create the same entry
  // first is harmless.
  const vc = useMemo(() => registerVillagerCombat(villager.id), [villager.id]);
  // Wave 51 (C5) · worn armor's HP bonus, applied the same way Defenders.tsx
  // applies `chestplateHp`/helmet to `ds.maxHp` — a plain per-render
  // statement OUTSIDE `registerVillagerCombat` itself (not baked into the
  // idempotent registration above), so re-gearing mid-fight is picked up
  // live. Only ever clamps `hp` DOWN when the new cap is now lower than the
  // current health — re-gearing can never be used as a free heal.
  vc.maxHp = VILLAGER_MAX_HP + villagerGearHpBonus(villager.gear);
  if (vc.hp > vc.maxHp) vc.hp = vc.maxHp;

  /** puts them on the seat that is theirs just now, or some way down on it or up from it, or on the one `inside` a room; whether
   *  there is one */
  const sit = (g: THREE.Group, dt: number, inside: Seat | null = null): boolean => {
    const before = seated.current?.within ? null : seated.current, on = inside ?? mob.sits ?? before?.on;
    const down = inside ? 1 : Math.max(0, Math.min(1, (before?.down ?? 0) + (mob.sits ? dt : -dt) * SITS_DOWN));
    seated.current = on && down > 0 ? { on, down, within: !!inside } : null;
    if (seated.current) onSeat(g, seated.current.on, down);
    const wantStance = mob.abed ? ASLEEP : down > 0.5 ? ON_A_SEAT : null;
    if (stance !== wantStance) setStance(wantStance);
    return !!seated.current;
  };

  useWorldFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const walker = (own.current ??= setsOut(villager, home));
    mob.clip = clip;

    // Downed (game/actorDowned.ts): hidden and frozen where they fell until they are up again, whatever their Agent wants
    if (applyDownedGate(vc, g)) return;

    // an intent of the Agent's that drives a figure takes the frame, the routine every other (ai/core/intentDrive.ts)
    const agent = agentManager.get(villager.id);
    // ...and neither has it while the player talks to them, wherever they stand: they look at the player
    const talk = inTalkWith(villager.id);
    if (talk) {
      if (loop === !!talk.clip) setLoop(!talk.clip);
      if (clip !== (talk.clip ?? AT_REST)) setClip(talk.clip ?? AT_REST);
      if (agent && !mob.indoors) holdBack(agent); // (in a house they are where they were to go)
      if (seated.current?.within) return;
      if (seated.current || mob.sits) { // at table they stay as they sit, once they have sat down
        g.position.set(walker.x, footing(villager.world ?? null, walker, dt), walker.z);
        g.rotation.set(0, figureTurn(walker.yaw), 0, 'YXZ');
        if (sit(g, dt)) return;
      }
      g.rotation.y += wrapAngle(figureTurn(yawTo(g.position, playerState)) - g.rotation.y) * Math.min(1, dt * TURNS);
      // (who sits by the fire, or works at something, turns back to it afterwards; anybody else goes on from here)
      const stays = mob.indoors ? NORTH : agent?.intent?.type === 'PLAY_ANIM' ? agent.yaw : null;
      if (stays === null) {
        walker.yaw = g.rotation.y - figureTurn(0);
        if (agent) agent.yaw = walker.yaw;
      }
      askew.current = stays === null ? 0 : wrapAngle(g.rotation.y - figureTurn(stays));
      return;
    }
    askew.current = Math.abs(askew.current) < 0.01 ? 0 : askew.current * (1 - Math.min(1, dt * TURNS));
    const intent = agent?.intent;
    const wantLoop = intent?.type === 'PLAY_ANIM' ? intent.loop : true; // (the routine's own clips all go round)
    if (loop !== wantLoop) setLoop(wantLoop);
    const wantCarrying = agent?.bb.carrying ?? null;
    if (carrying !== wantCarrying) setCarrying(wantCarrying);

    const driving = driveIntent(agent, dt);
    let wantClip: string | null;
    if (agent && driving) {
      // the figure goes where the Agent is, and its own routine picks up from there once the intent ends
      walker.x = agent.position.x;
      walker.z = agent.position.z;
      walker.yaw = agent.yaw;
      walker.nav = undefined; // (what way it had was from another place)
      wantClip = gaitClip(driving, agent);
    } else {
      wantClip = routine(villager, walker, home, dt);
    }
    if (wantClip && clip !== wantClip) setClip(wantClip);

    mob.x = walker.x;
    mob.z = walker.z;
    g.visible = true;
    g.position.set(walker.x, footing(villager.world ?? null, walker, dt), walker.z);
    g.rotation.set(0, figureTurn(walker.yaw) + askew.current, 0, 'YXZ');
    sit(g, dt, mob.abed || mob.indoors ? atRest(g, villager.id, mob, askew.current) : null);
  });

  return (
    <group ref={group}>
      <RiggedFigure config={config} clip={clip} loop={loop} timeScale={0.9} stance={stance} onReady={setRig} />
      {/* what they wear, and no weapon; a hauler has the basket on their back and the load in their hand */}
      <LoadoutGear rig={rig} who={villager.id} gear={villager.gear} />
      {rig && carrying && clip !== DRINKS && stance !== ON_A_SEAT && createPortal(<ResourceProp resource={carrying.resource} />, rig.grips.right)}
      {rig && (clip === DRINKS || stance === ON_A_SEAT) && <Supper rig={rig} />}
    </group>
  );
}

export default function Villagers() {
  const allVillagers = useGameStore((s) => s.villagers);
  const destination = useGameStore((s) => s.destination);
  useGroundVersion();
  useWorldFrame(stepVillageTalk);
  useWorldFrame(stepVoices);
  // nobody is there before the ground is: with it a plot out of reach is brought in (game/claims.ts), and their homes on it
  if (destination !== null && getMountedRegion() !== destination) return null;
  const villagers = allVillagers.filter((v) => v.job !== 'defender' && inWorld(v, destination));
  return (
    <>
      {villagers.map((v) => <VillagerFigure key={v.id} villager={v} />)}
    </>
  );
}
