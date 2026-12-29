'use client';
// A brick figure that moves: put together for a look (lib/rig/assemble.ts) and playing whatever clip it is told to. Everybody
// is drawn by it, the player's own figure and those of the menus, the court, the villagers and the foes, and they are all as
// tall as one another, as the original's are (lib/scale.ts).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { RiggedMinifig } from '@/lib/minifigRig';
import type { Stance } from '@/lib/rig/stances';
import type { FigureLook } from '@/game/types';
import { useAppStore } from '@/game/store/appStore';
import { GRAPHICS_PROFILES } from '@/game/graphicsProfiles';
import { playerState } from '@/game/playerState';
import { FIDGET_CLIPS } from '@/ai/actions/ambient';
import { pick } from '@/lib/rng';
import { useRig } from './useRig';

/** how often it is asked whether a figure is too far off to be drawn (seconds) */
const LOOK_EVERY = 0.2;
const at = new THREE.Vector3(), player = new THREE.Vector3();

export default function RiggedFigure({
  config, clip, loop = true, timeScale = 1, onClipEnd, onReady, lodExempt = false, stance = null, cue, from = 0,
}: {
  config: FigureLook;
  clip: string;
  loop?: boolean;
  timeScale?: number;
  onClipEnd?: () => void;
  onReady?: (rig: RiggedMinifig) => void;
  /** drawn however far off it is: for whoever the player has business with. The cutoff of the Performance quality
   *  (`characterLodDistance`) thins out crowds, and must not make somebody unfindable. (A question, if that changes.) */
  lodExempt?: boolean | (() => boolean);
  /** how some of its limbs are held whatever it plays: in the saddle, as a prisoner (lib/rig/stances.ts) */
  stance?: Stance | null;
  /** a change plays the clip again from `from`: a swing, swung again (MinifigAnimator's play) */
  cue?: number;
  /** the frame the clip is started from: a blow that lands at once shows from its hit (game/combat/fightClips.ts) */
  from?: number;
}) {
  const rig = useRig(config);
  const endRef = useRef(onClipEnd);
  endRef.current = onClipEnd;

  // (before it is first drawn: whoever arms it does so in time, and one who puts on another look goes on as they were)
  const last = useRef(rig);
  useLayoutEffect(() => {
    if (!rig) return;
    if (last.current && last.current !== rig) rig.animator.takeOver(last.current.animator);
    last.current = rig;
    onReady?.(rig);
  }, [rig]);
  useEffect(() => { rig?.animator.stand(stance); }, [rig, stance]);

  useEffect(() => {
    rig?.animator.play(clip, { loop, timeScale, onEnd: () => endRef.current?.(), cue, from })
      .catch((e) => console.error('clip load failed', e));
  }, [rig, clip, loop, timeScale, cue, from]);

  const lodDistance = useAppStore((s) => GRAPHICS_PROFILES[s.settings.graphicsQuality].characterLodDistance);
  const wait = useRef(0);
  const near = useRef(true);
  useFrame((_, dt) => {
    if (!rig) return;
    // (with no such distance everybody is drawn, however far off)
    if (lodDistance === null || (typeof lodExempt === 'function' ? lodExempt() : lodExempt)) near.current = true;
    else if ((wait.current -= dt) <= 0) {
      wait.current = LOOK_EVERY;
      // from where the player stands: the camera of third person swings about him as he looks round
      const { x, y, z } = playerState;
      near.current = rig.group.getWorldPosition(at).distanceTo(player.set(x, y, z)) <= lodDistance;
    }
    // with a figure too far off goes all it holds and wears, and its animation stands still
    rig.group.visible = near.current;
    if (near.current) rig.animator.update(Math.min(dt, 0.06));
  });

  return rig && <primitive object={rig.group} />;
}

const REST_CLIP = 'anim_r_restpose';
// (wide apart, and each figure's own: a crowd must not move as one)
const IDLE_FIDGET_MIN_REST = 4;
const IDLE_FIDGET_MAX_REST = 11;

function randomFidgetRest() {
  return IDLE_FIDGET_MIN_REST + Math.random() * (IDLE_FIDGET_MAX_REST - IDLE_FIDGET_MIN_REST);
}

/** What a figure that only stands about plays: at rest, and now and then one of the small gestures the court's own Agents
 *  play (`idle_fidget`, ai/actions/ambient.ts). For those who have no Agent: Cedric's men by their fire. */
export function useIdleFidget() {
  const [clip, setClip] = useState(REST_CLIP);
  const [loop, setLoop] = useState(true);
  const restTimer = useRef(randomFidgetRest());

  useFrame((_, dt) => {
    if (clip !== REST_CLIP) return; // mid-fidget already — onClipEnd below settles it
    restTimer.current -= dt;
    if (restTimer.current > 0) return;
    setClip(pick(FIDGET_CLIPS));
    setLoop(false);
  });

  const onClipEnd = () => {
    setClip(REST_CLIP);
    setLoop(true);
    restTimer.current = randomFidgetRest();
  };

  return { clip, loop, onClipEnd };
}
