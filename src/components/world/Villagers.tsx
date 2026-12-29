'use client';
// The villagers of the world the player is in, as drawn. What they do is decided elsewhere: by their Agent (src/ai)
// where it has something for them, and otherwise by their own routine (game/villagerRoutine.ts). Defenders are drawn by
// Defenders.tsx, which fights for them too.
import { useMemo, useRef, useState } from 'react';
import { createPortal } from '@react-three/fiber';
import type * as THREE from 'three';
import { agentManager } from '@/ai/core/AgentManager';
import { driveIntent, gaitClip } from '@/ai/core/intentDrive';
import { applyDownedGate } from '@/game/actorDowned';
import { villagerConfig } from '@/game/data/villagerLooks';
import { villagerHomeSpot } from '@/game/data/villagers';
import { lyingIn } from '@/game/beds';
import { figureTurn, NORTH } from '@/game/facing';
import { getMountedRegion } from '@/game/ground';
import { standingIn } from '@/game/indoors';
import { footing } from '@/game/walking';
import { useGameStore } from '@/game/store/gameStore';
import { inWorld, type FigureLook, type ItemId, type Villager } from '@/game/types';
import { registerVillagerCombat, VILLAGER_MAX_HP, villagerGearHpBonus } from '@/game/villagerCombat';
import { registerVillagerMob, type VillagerMob } from '@/game/villagerMobs';
import { newWalker, routine } from '@/game/villagerRoutine';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { ASLEEP } from '@/lib/rig/stances';
import { ResourceProp } from '../character/gear/carried';
import LoadoutGear from '../character/LoadoutGear';
import RiggedFigure from '../character/RiggedFigure';
import { useGroundVersion } from './useGround';
import { useWorldFrame } from './useWorldFrame';

/** The figure of somebody who lies in their bed, or is in a house: there one sees them only if one has come in as well. */
function atRest(g: THREE.Group, id: string, { abed, indoors }: VillagerMob): void {
  const { buildings, interior } = useGameStore.getState(), house = indoors && buildings.find((b) => b.id === indoors);
  g.visible = !indoors || interior === indoors;
  if (!g.visible) return;
  const bed = abed && buildings.find((b) => b.id === abed);
  if (bed) {
    const { x, y, z, turn } = lyingIn(bed);
    g.position.set(x, y, z);
    g.rotation.set(-Math.PI / 2, turn, 0);
  } else if (house) {
    const spot = standingIn(house, id);
    g.visible = !!spot;
    if (spot) g.position.set(spot.x, 0, spot.z);
    g.rotation.y = figureTurn(NORTH);
  }
}

function VillagerFigure({ villager }: { villager: Villager }) {
  const group = useRef<THREE.Group>(null);
  const [clip, setClip] = useState('anim_r_restpose');
  const [loop, setLoop] = useState(true);
  const [asleep, setAsleep] = useState(false);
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
  const [walker] = useState(() => newWalker(villager, home));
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

  useWorldFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    mob.clip = clip;

    // Downed (game/actorDowned.ts): hidden and frozen where they fell until they are up again, whatever their Agent wants
    if (applyDownedGate(vc, g)) return;

    // an intent of the Agent's that drives a figure takes the frame, the routine every other (ai/core/intentDrive.ts)
    const agent = agentManager.get(villager.id);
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
      wantClip = gaitClip(driving, agent);
    } else {
      wantClip = routine(villager, walker, home, dt);
    }
    if (wantClip && clip !== wantClip) setClip(wantClip);

    mob.x = walker.x;
    mob.z = walker.z;
    g.visible = true;
    g.position.set(walker.x, footing(villager.world ?? null, walker, dt), walker.z);
    g.rotation.set(0, figureTurn(walker.yaw), 0, 'YXZ');
    if (asleep !== !!mob.abed) setAsleep(!!mob.abed);
    if (mob.abed || mob.indoors) atRest(g, villager.id, mob);
  });

  return (
    <group ref={group}>
      <RiggedFigure config={config} clip={clip} loop={loop} timeScale={0.9} stance={asleep ? ASLEEP : null} onReady={setRig} />
      {/* what they wear, and no weapon; a hauler has the basket on their back and the load in their hand */}
      <LoadoutGear rig={rig} gear={villager.gear} />
      {rig && carrying && createPortal(<ResourceProp resource={carrying.resource} />, rig.grips.right)}
    </group>
  );
}

export default function Villagers() {
  const allVillagers = useGameStore((s) => s.villagers);
  const destination = useGameStore((s) => s.destination);
  useGroundVersion();
  // nobody is there before the ground is: with it a plot out of reach is brought in (game/claims.ts), and their homes on it
  if (destination !== null && getMountedRegion() !== destination) return null;
  const villagers = allVillagers.filter((v) => v.job !== 'defender' && inWorld(v, destination));
  return (
    <>
      {villagers.map((v) => <VillagerFigure key={v.id} villager={v} />)}
    </>
  );
}
