'use client';
// The player's picture beside how they are: themselves, head and shoulders, in what they wear and in the light of the style.
// They look about them, keep an eye on the nearest foe, start at a blow, and hang their head the less vigour they have.
//
// It is a view of its own (what is shown over the world is no part of the world's scene) and draws only while something in
// it moves.
import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Box3, type PerspectiveCamera } from 'three';
import { Armour } from '@/components/character/gear/armor';
import { useRig } from '@/components/character/useRig';
import Icon from '@/components/ui/icons/Icon';
import { combatState, foesIn } from '@/game/combat';
import { bestChestplateOwned } from '@/game/data/armor';
import { yawTo } from '@/game/facing';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import type { ChestplateTier } from '@/game/types';
import { calm } from '@/lib/calm';
import { clamp, clamp01, wrapAngle } from '@/lib/math';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { useSkin } from '@/skins/Dressed';
import { useRafPoll } from './useRafPoll';

/** The camera: from the chest up it shows them, at least so far, and to the top of what they wear on their head if that is
 *  higher, though of the tallest horns and hats only so much (metres); its field of view, and how much from above it looks
 *  (degrees). */
const LOW = 0.94, HIGH = 1.96, HIGHEST = 2.3, VIEW = 14, ABOVE = 4;
/** They stand half turned to the middle of the window, and a neck goes only so far (radians). */
const BODY = 0.36, NECK = 1.1;
/** Where they look when there is nothing to look at, how far aside they glance now and then, for how long and how often
 *  (radians; milliseconds, the least and the most). */
const REST = 0.16, ASIDE = 0.75, GLANCE = [900, 2200], EVERY = [4500, 9500];
/** Foes this near they keep an eye on (metres). */
const WARY = 20;
/** Below this share of their vigour the head begins to sink, as far as this at last; and a blow throws it back so far. */
const WEARY = 0.45, SINKS = 0.42, BLOW = 0.4;
/** How quickly the head goes where it wants to (a second), what is as good as there (radians), and the longest step it takes from
 *  one picture to the next (seconds): the one before may have been drawn long ago. */
const QUICK = 7, THERE = 0.004, STEP = 1 / 30;
/** pictures come in some time after the figure they are on: so long it goes on being drawn after a change (milliseconds) */
const SETTLES = 3000;

const between = ([least, most]: readonly number[]) => least + Math.random() * (most - least);

/** how far to the player's right the nearest foe is that they are wary of (radians), or null */
function foeAt(): number | null {
  let near = WARY, right: number | null = null;
  for (const { mob } of foesIn(useGameStore.getState().destination)) {
    const far = Math.hypot(mob.x - playerState.x, mob.z - playerState.z);
    if (mob.state === 'dying' || far >= near) continue;
    near = far;
    right = -wrapAngle(yawTo(playerState, mob) - playerState.yaw);
  }
  return right;
}

function Bust({ rig, helmet, plate, rests }: { rig: RiggedMinifig; helmet: boolean; plate: ChestplateTier | null; rests: boolean }) {
  const invalidate = useThree((s) => s.invalidate), camera = useThree((s) => s.camera) as PerspectiveCamera;
  // how they hold their head, and how they want to: to the right as one sees them, and bent down (radians)
  const head = useRef({ right: REST, down: 0 }), wants = useRef({ right: REST, down: 0 });
  const glance = useRef({ right: REST, until: 0, next: performance.now() + between(EVERY) });
  const flash = useRef(0), settled = useRef(0);
  const onItsWay = () => Math.abs(head.current.right - wants.current.right) > THERE || Math.abs(head.current.down - wants.current.down) > THERE;

  useEffect(() => {
    // (the head's own hat is out of sight under a helmet, which is no higher than the least; and a figure that has only just been
    // put together does not know yet where any part of it is)
    rig.group.updateWorldMatrix(true, true);
    const top = helmet ? HIGH : clamp(new Box3().setFromObject(rig.joints.head).max.y + 0.03, HIGH, HIGHEST);
    const half = (top - LOW) / 2, far = half / Math.tan((VIEW * Math.PI) / 360), up = (ABOVE * Math.PI) / 180;
    camera.position.set(0, LOW + half + far * Math.sin(up), far * Math.cos(up));
    camera.lookAt(0, LOW + half, 0);
  }, [camera, rig, helmet]);
  useEffect(() => {
    settled.current = performance.now() + SETTLES;
    invalidate();
  }, [rig, helmet, plate, invalidate]);

  useRafPoll(100, () => {
    if (rests) return;
    const now = performance.now(), foe = foeAt(), idle = calm(), about = glance.current;
    if (foe === null && !idle && now > about.next) glance.current = { right: REST + (Math.random() - 0.5) * 2 * ASIDE, until: now + between(GLANCE), next: now + between(EVERY) };
    wants.current.right = clamp(foe ?? (now < glance.current.until ? glance.current.right : REST), BODY - NECK, BODY + NECK);
    wants.current.down = SINKS * clamp01(1 - combatState.hp / combatState.maxHp / WEARY);
    if (combatState.flash > flash.current && !idle) head.current.down -= BLOW;
    flash.current = combatState.flash;
    if (onItsWay()) invalidate();
  });

  useFrame((_, dt) => {
    const has = head.current, step = Math.min(dt, STEP), goes = 1 - Math.exp(-step * QUICK);
    has.right += (wants.current.right - has.right) * goes;
    has.down += (wants.current.down - has.down) * goes;
    rig.animator.glance = has.right - BODY;
    rig.animator.update(step);
    rig.joints.head.rotateX(has.down);
    if (onItsWay() || performance.now() < settled.current) invalidate();
  });

  return (
    <group rotation-y={BODY}>
      <primitive object={rig.group} />
      <Armour rig={rig} helmet={helmet} plate={plate} />
    </group>
  );
}

/** An event manager that listens to nothing: nobody points at this picture, and the usual one, put off by a picture that goes
 *  again at once, looked for a parent that was there no longer. */
const NO_EVENTS = () => ({ enabled: false, priority: 0, connected: false, handlers: {}, connect: () => {}, disconnect: () => {} } as never);

export default function Portrait({ rests }: { rests: boolean }) {
  const rig = useRig(useGameStore((s) => s.character));
  const helmet = useGameStore((s) => (s.inventory.helmet ?? 0) > 0), plate = useGameStore((s) => bestChestplateOwned(s.inventory)?.id ?? null);
  const { light } = useSkin();
  if (!rig) return <Icon name="helm" />;
  return (
    <Canvas flat dpr={[1, 2]} frameloop="demand" resize={{ debounce: 0 }} camera={{ fov: VIEW, near: 1, far: 12 }} events={NO_EVENTS} aria-hidden="true">
      <hemisphereLight args={[light.above, light.below, 2]} />
      <directionalLight color={light.front} intensity={2.6} position={[-1, 5, 8]} />
      <directionalLight color={light.left} intensity={2.2} position={[-7, 3, -4]} />
      <directionalLight color={light.right} intensity={2.2} position={[7, 3, -4]} />
      <Bust rig={rig} helmet={helmet} plate={plate} rests={rests} />
    </Canvas>
  );
}
