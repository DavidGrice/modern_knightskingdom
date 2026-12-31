'use client';
// Those who fight beside the player in the world where they are (game/allies.ts): the guards who keep watch in a settlement, and
// whoever else is called to a battle there. And the traveler whom the player brings somewhere (game/escort.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import RiggedFigure from '../character/RiggedFigure';
import LoadoutGear from '../character/LoadoutGear';
import { applyDownedGate } from '@/game/actorDowned';
import { dismiss, enlist, type Fellow } from '@/game/allies';
import { stepAlly, type Bearing } from '@/game/allyFight';
import { attackClip, heldSwing, instantSwing, loadoutArms, runClip, walkClip } from '@/game/combat/fightClips';
import { villagerConfig } from '@/game/data/villagerLooks';
import { villagerHomeSpot } from '@/game/data/villagers';
import { useSoldiers } from '@/game/lastBattle';
import { worldEnv } from '@/game/env';
import { tickEscort, travelerWith } from '@/game/escort';
import { figureTurn } from '@/game/facing';
import { guardFighter } from '@/game/garrisonDays';
import { garrisonOf } from '@/game/garrisons';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import { preloadClip, type RiggedMinifig } from '@/lib/minifigRig';
import { useWorldFrame } from '../world/useWorldFrame';

const REST = 'anim_r_restpose';

export function AllyFigure({ who }: { who: Fellow }) {
  const ally = useMemo(() => enlist(who), [who]);
  useEffect(() => () => dismiss(who.id), [who.id]);
  const arms = loadoutArms(who.loadout), attack = attackClip(arms), run = runClip(arms), walk = walkClip(arms);
  const swing = who.loadout === 'bow' ? heldSwing(attack, who.every) : instantSwing(attack, who.every);
  useEffect(() => { preloadClip(attack); }, [attack]);
  const group = useRef<THREE.Group>(null), bearing = useRef<Bearing>({ yaw: 0, swings: 0, drawn: null });
  const [clip, setClip] = useState(REST), [cue, setCue] = useState(0), [rig, setRig] = useState<RiggedMinifig | null>(null);

  useWorldFrame((_, dt) => {
    const g = group.current, b = bearing.current;
    if (!g || applyDownedGate(ally, g)) return;
    const does = stepAlly(ally, who, b, swing, dt);
    g.position.set(ally.x, ally.y, ally.z);
    g.rotation.y = figureTurn(b.yaw);
    const plays = { rests: REST, walks: walk, runs: run, fights: attack }[does];
    if (plays !== clip) setClip(plays);
    if (b.swings !== cue) setCue(b.swings);
  });

  return (
    <group ref={group}>
      <RiggedFigure config={who.look} clip={clip} onReady={setRig} loop={clip !== attack} timeScale={clip === attack ? swing.timeScale : 1} cue={cue} from={clip === attack ? swing.from : 0} />
      <LoadoutGear rig={rig} who={who.id} loadout={who.loadout} tier={who.tier} gear={who.gear} />
    </group>
  );
}

/** The guards of the settlement that the player is in, with what they can do today. */
export function garrisonHere(st: Pick<GameState, 'destination' | 'villagers' | 'claimedWorlds' | 'gifts' | 'pieces' | 'buildings' | 'chronicle'>): Fellow[] {
  const world = st.destination;
  if (!world) return [];
  return garrisonOf(st.villagers, world).map((v) => {
    const { hp, dmg, cd } = guardFighter(v, st, worldEnv.dayCount);
    return { id: v.id, name: v.name, world, look: villagerConfig(v), loadout: v.loadout, tier: v.loadoutTier, gear: v.gear, health: hp, strike: dmg, every: cd, post: villagerHomeSpot(v.id, world, st.claimedWorlds), villager: v };
  });
}

export default function Allies() {
  const villagers = useGameStore((s) => s.villagers), destination = useGameStore((s) => s.destination), buildings = useGameStore((s) => s.buildings);
  const claimedWorlds = useGameStore((s) => s.claimedWorlds), pieces = useGameStore((s) => s.pieces), gifts = useGameStore((s) => s.gifts), chronicle = useGameStore((s) => s.chronicle);
  const guards = useMemo(() => garrisonHere({ destination, villagers, claimedWorlds, gifts, pieces, buildings, chronicle }), [destination, villagers, claimedWorlds, gifts, pieces, buildings, chronicle]);
  const sideQuest = useGameStore((s) => s.sideQuest), interior = useGameStore((s) => s.interior), walksWith = useMemo(() => travelerWith({ sideQuest, destination, interior }), [sideQuest, destination, interior]);
  useWorldFrame(() => tickEscort(useGameStore.getState()));
  const soldiers = useSoldiers((s) => s.all);
  return [...guards, ...(walksWith ? [walksWith] : []), ...soldiers].map((who) => <AllyFigure key={who.id} who={who} />);
}
