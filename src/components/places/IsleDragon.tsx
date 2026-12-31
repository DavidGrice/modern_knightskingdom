'use client';
// The dragon of the Ember Isle, on its bed (game/wilds/isle/dragon.ts): with its wings spread over the ground and its head down as long as it
// sleeps, and with both of them up, breathing fire, once it is awake.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { damagePlayer } from '@/game/combat';
import { BREATH_SECONDS, type Breath } from '@/game/dragonBreath';
import { figureTurn, yawTo } from '@/game/facing';
import { playerState } from '@/game/playerState';
import { LOTS } from '@/game/realm/plan';
import { useGameStore } from '@/game/store/gameStore';
import { PLATE } from '@/game/wilds/helpers';
import { BURNED, dragon, stepDragon } from '@/game/wilds/isle/dragon';
import { BED, DRAGON } from '@/game/wilds/isle/plan';
import { audio } from '@/lib/audio';
import { wrapAngle } from '@/lib/math';
import DragonBreath from '../world/DragonBreath';
import { loadDragonRig, type DragonRig } from '../world/DragonOmen';
import { useWorldFrame } from '../world/useWorldFrame';

const PLACE = 'ember-isle', { x: X, z: Z } = LOTS[PLACE], FLOOR = BED.up * PLATE;
/** how high the middle of its body is over the ground as it lies, and as it is up (metres), and how far its wings are raised then and its
 *  head is lowered (radians) */
const LIES = { high: 1.15, wings: -0.2, head: 0.4 }, UP = { high: 2.1, wings: 0.75, head: -0.2 };
/** how fast it goes over from the one to the other, and how fast it turns to somebody (radians a second) */
const RISES = 1.6, TURNS = 1.1;
const SAYS = { stirs: 'The dragon stirs in its sleep.', blinks: 'The dragon opens one eye. Stand still!', wakes: 'The dragon is awake! Run!', sleeps: 'The dragon lies down again.' } as const;

/** on which side of its body a wing is: 1 to the east of a dragon that looks south, -1 to the west. (The rig hangs upside down in its group.) */
const sideOf = (wing: THREE.Object3D): number => Math.sign(wing.position.x + (wing.parent?.position.x ?? 0)) || 1;

export default function IsleDragon() {
  const [rig, setRig] = useState<DragonRig | null>(null), group = useRef<THREE.Group>(null), breath = useRef<Breath | null>(null);
  const t = useRef(0), up = useRef(0), was = useRef({ x: 0, z: 0 });
  useEffect(() => {
    let live = true;
    void loadDragonRig().then((loaded) => { if (live) setRig(loaded); });
    return () => { live = false; };
  }, []);
  useWorldFrame((_, dt) => {
    const g = group.current;
    if (!g || !rig || dt <= 0) return;
    t.current += dt;
    if (useGameStore.getState().destination === PLACE) {
      const { x, y, z } = playerState, at = { x: x - X, z: z - Z }, moved = Math.hypot(x - was.current.x, z - was.current.z) / dt;
      was.current = { x, z };
      // (whoever has just come from somewhere else has not run there)
      const news = stepDragon(dt, at, Math.hypot(at.x - DRAGON.x, at.z - DRAGON.z), moved > 30 ? 0 : moved);
      if (news === 'breathes') {
        breath.current = { t: 0, over: [{ x, y: y + 0.4, z }] };
        audio.playAt('flame', X + DRAGON.x, Z + DRAGON.z, 1);
      } else if (news === 'burns') damagePlayer(BURNED);
      else if (news) {
        useGameStore.getState().notify(SAYS[news], news === 'wakes', 'skull');
        if (news !== 'sleeps') audio.playAt('ram', X + DRAGON.x, Z + DRAGON.z, news === 'wakes' ? 1 : 0.4);
      }
    }
    up.current += Math.max(-dt * RISES, Math.min(dt * RISES, (dragon.isAwake ? 1 : dragon.wakes > 0.75 ? 0.15 : 0) - up.current));
    // (its flanks go up and down as it breathes, slower while it sleeps)
    const k = up.current, mix = (a: number, b: number): number => a + (b - a) * k, breathes = Math.sin(t.current * mix(1.1, 2.4));
    g.position.y = FLOOR + mix(LIES.high, UP.high) + 0.05 * breathes;
    const wings = mix(LIES.wings, UP.wings) + breathes * mix(0.03, 0.2);
    for (const wing of [rig.wingL, rig.wingR]) wing.rotation.z = -sideOf(wing) * wings;
    rig.tail.rotation.x = Math.sin(t.current * 0.7) * mix(0.03, 0.14);
    rig.head.rotation.x = mix(LIES.head, UP.head);
    const looks = dragon.isAwake ? figureTurn(yawTo({ x: X + DRAGON.x, z: Z + DRAGON.z }, playerState)) : figureTurn(DRAGON.yaw), off = wrapAngle(looks - g.rotation.y);
    g.rotation.y += Math.max(-TURNS * dt, Math.min(TURNS * dt, off));
    if (breath.current && breath.current.t > BREATH_SECONDS) breath.current = null;
  });
  if (!rig) return null;
  return (
    <>
      <group ref={group} position={[DRAGON.x, FLOOR, DRAGON.z]} rotation-y={figureTurn(DRAGON.yaw)}><primitive object={rig.root} /></group>
      <group position={[-X, 0, -Z]}><DragonBreath breath={breath} mouth={rig.mouth} /></group>
    </>
  );
}
