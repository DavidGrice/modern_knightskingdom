'use client';
// The player's own figure, seen in third person. What it plays goes by what the player does: a walk or a run, the swing of
// a tool, an emote, and the attack of the weapon readied (game/combat/fightClips.ts), each played from the frame its blow
// lands or its bolt or arrow is loosed: the click's.
import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '@/game/store/gameStore';
import RiggedFigure from '../character/RiggedFigure';
import { Armour } from '../character/gear/armor';
import { Armed } from '../character/gear/held';
import { useCover } from '../world/silhouettes';
import { bestChestplateOwned } from '@/game/data/armor';
import { preloadClip, type RiggedMinifig } from '@/lib/minifigRig';
import { playerState } from './PlayerController';
import { ON_A_SEAT } from '@/lib/rig/stances';
import { activeMelee, activeRanged, bowDrawn, combatState, cooldownOf } from '@/game/combat';
import { attackClip, avatarClip, instantSwing, playerArms, runClip, swingSeconds } from '@/game/combat/fightClips';
import { gameClock } from '@/game/clock';
import { crewSits } from '@/game/crew';
import { figureTurn } from '@/game/facing';
import { EYE_HEIGHT } from '@/game/data/world';
import { seesFromWithin } from '@/game/riding';
import { TOO_NEAR } from './cameraRig';
import { usePlayerHolds } from './usePlayerHolds';

export default function PlayerAvatar() {
  const character = useGameStore((s) => s.character);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const emote = useGameStore((s) => s.emote);
  const holder = useRef<THREE.Group>(null);
  useCover(holder);
  const [clip, setClip] = useState('anim_r_restpose');
  // (a run is played faster in a dodge: its pace is taken up as this renders)
  const [dodging, setDodging] = useState(false);
  const [rig, setRig] = useState<RiggedMinifig | null>(null);
  const holds = usePlayerHolds();
  // (at a siege engine that has a seat)
  const [sits, setSits] = useState(false);
  // G-10 · the attack (or the longbow's draw) his clip was last started for, and how that clip plays (null for any
  // other: his gait, a gather's swing, an emote)
  const [cue, setCue] = useState(0);
  const strike = useRef<{ timeScale: number; from: number } | null>(null);
  // whether a strike is on: its start and its end each re-render the figure (a gather's swing after a sword's cut is the
  // same clip, and must loop again at its own pace from its first frame)
  const [striking, setStriking] = useState(false);
  // whoever owns armour wears it, and the best plate of theirs
  const hasHelmet = useGameStore((s) => (s.inventory.helmet ?? 0) > 0);
  const plateTier = useGameStore((s) => bestChestplateOwned(s.inventory)?.id ?? null);
  const emoteSeq = useRef(0);
  const emoteActive = useRef(false);
  /** what he fights with, whatever tool he has in hand just now */
  const readied = () => playerArms({ ranged: activeRanged(), melee: activeMelee(), shield: holds.shield });
  // G-10 · the readied weapon's attack clip fetched as it is readied, not at his first swing (a clip loads on first play)
  const readiedAttack = attackClip(readied());
  useEffect(() => { preloadClip(readiedAttack); }, [readiedAttack]);

  useFrame(({ camera }) => {
    const g = holder.current;
    const nowDodging = gameClock.now() < combatState.dodgeUntil;
    if (nowDodging !== dodging) setDodging(nowDodging);
    if (crewSits() !== sits) setSits(crewSits());
    if (g) {
      const { x, y, z } = camera.position, near = Math.hypot(x - playerState.x, y - playerState.y - EYE_HEIGHT, z - playerState.z) < TOO_NEAR;
      g.visible = !seesFromWithin() && !near; // (the saddle is always seen from in first person: cameraRig.ts)
      g.position.set(playerState.x, playerState.y, playerState.z);
      // a dodge is run the way it goes, not the way he looks
      g.rotation.y = figureTurn(nowDodging ? Math.atan2(-combatState.dodgeDir.x, -combatState.dodgeDir.z) : playerState.yaw);
    }
    // emote takes priority until its clip ends
    if (emote && emote.seq !== emoteSeq.current) {
      emoteSeq.current = emote.seq;
      emoteActive.current = true;
      // G-10 · an emote plays from its first frame at its own pace, whatever swing came before it
      strike.current = null;
      if (striking) setStriking(false);
      setClip(emote.clip);
      return;
    }
    if (emoteActive.current) return;
    // G-10 · his attack's clip from the frame of the click — the blow's, or the bolt's or arrow's release — fitted to
    // the weapon's cooldown, shown for as long as it moves; a longbow being drawn plays its clip from the start
    const ranged = activeRanged(), arms = readied();
    const drawing = ranged === 'longbow' && combatState.drawStart > 0;
    const attack = instantSwing(attackClip(arms), cooldownOf(ranged ?? activeMelee()));
    const attacking = !drawing && (gameClock.now() - combatState.attackAt) / 1000 < swingSeconds(attack);
    const next = avatarClip({ acting: playerState.acting, attacking, drawing, speed: playerState.speed, arms });
    strike.current = playerState.acting ? null : attacking ? attack : drawing ? { timeScale: 1, from: 0 } : null;
    if (!!strike.current !== striking) setStriking(!!strike.current);
    const c = drawing ? combatState.drawStart : combatState.attackAt;
    if (c !== cue) setCue(c);
    if (next !== clip) setClip(next);
  });

  if (!character || cameraMode !== 'third') return null;
  return (
    <group ref={holder}>
      <RiggedFigure
        config={character}
        clip={clip}
        loop={!emoteActive.current && !strike.current}
        timeScale={strike.current ? strike.current.timeScale : clip === 'anim_g_swordswish' ? 2
          : clip === runClip(readied()) ? (dodging ? 1.9 : 1.3) : 1}
        cue={cue}
        from={strike.current?.from ?? 0}
        stance={sits ? ON_A_SEAT : null}
        onReady={setRig}
        onClipEnd={() => {
          // an emote's end (an attack's clip holds its last frame till the frame loop above moves on)
          if (!emoteActive.current) return;
          emoteActive.current = false;
          setClip('anim_r_restpose');
        }}
      />
      {rig && <Armed rig={rig} arms={{ weapon: holds.has, shield: holds.shield }} design={holds.design} loaded={holds.loaded} drawn={bowDrawn} />}
      {rig && <Armour rig={rig} helmet={hasHelmet} plate={plateTier} />}
    </group>
  );
}
