'use client';
// Renders a prop with its lab-charted moving parts actually moving: horses, and
// what rolls on wheels.
//
// Roles come from the rig lab (lib/propRig.ts); this file only decides what
// each role DOES. Everything is driven off one useFrame with no per-frame
// allocation and no React state. An asset that has no rig to load is not drawn
// (lib/propRig.ts says why, in development).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { loadRiggedProp, type RiggedProp as Rig } from '@/lib/propRig';
import type { PieceHeight } from '@/lib/scale';

/** the lab numbers a model's wheels, or names them by where they are: front, middle or back, left or right */
const WHEEL_RE = /^wheel_(\d+|[FMB][LR])$/;
/** module-level scratch — a field of carts should not allocate per frame */
const spinQuat = new THREE.Quaternion();

/** The walk cycle's clock moved on by a frame (`dt`): faster as the prop moves faster (`gaitSpeed`, metres a second),
 *  for a standalone horse's four numbered legs and a team's named ones alike — and once a frame, whichever of the two
 *  it drives. Each block advanced it on its own, and both run for the merchant's team while it moves, so the team
 *  stepped at twice a standalone horse's cadence (ROADMAP.md, "the merchant's team trotted at twice its cadence"). A prop
 *  with no legs is moved on only while it moves, as the standalone block always moved it. */
export function stepGait(clock: number, dt: number, gaitSpeed: number, parts: Record<string, THREE.Group>): number {
  if (gaitSpeed > 0.01 || parts['leg_upper#0'] || parts['horse_L_leg_FL_upper']) return clock + dt * (2.2 + gaitSpeed * 1.8);
  return clock;
}

export default function RiggedProp({
  assetId,
  height,
  gaitSpeed = 0,
  rolled,
  onReady,
}: {
  assetId: string;
  /** how tall a piece of the catalogue stands (metres); nothing else says so for itself (lib/scale.ts) */
  height?: PieceHeight;
  /** metres/second, for anything with a walk cycle (the horses). 0 means
   *  standing, which for a horse means grazing rather than frozen. */
  gaitSpeed?: number;
  /** how far it has rolled by now, for anything on wheels (metres; less again as it rolls back) */
  rolled?: () => number;
  /** told of its rig once that has loaded, before it is first drawn */
  onReady?: (rig: Rig) => void;
}) {
  const [rig, setRig] = useState<Rig | null>(null);
  const t = useRef(Math.random() * 100); // desync identical props
  const rest = useRef<Map<THREE.Group, number>>(new Map());
  const gait = useRef(Math.random() * 10);
  const restQuat = useRef<Map<THREE.Group, THREE.Quaternion>>(new Map());

  useEffect(() => {
    let alive = true;
    loadRiggedProp(assetId, height).then((r) => {
      if (!alive) return;
      if (!r) {
        setRig(null);
        return;
      }
      // each instance needs its own copy — parts are mutated per frame
      const clone = r.group.clone(true);
      const parts: Record<string, THREE.Group> = {};
      clone.traverse((o) => {
        const role = o.userData?.role as string | undefined;
        if (role) parts[role] = o as THREE.Group;
      });
      setRig({ group: clone, parts });
    });
    return () => { alive = false; };
  }, [assetId, height]);
  useLayoutEffect(() => { if (rig) onReady?.(rig); }, [rig]);

  useFrame((_, dt) => {
    if (!rig) return;
    t.current += dt;

    // --- wheels: turn with distance travelled, not with time ---
    const travelled = rolled?.();
    if (travelled !== undefined) {
      for (const [role, g] of Object.entries(rig.parts)) {
        if (!WHEEL_RE.test(role)) continue;
        // turn about the wheel's OWN axle (propRig measures it as the axis
        // the disc is thinnest along). Rotating every wheel about a fixed X
        // tumbled the ones whose axle runs along Z — the reported wobble. And
        // by its own size: distance / radius is what makes rolling read as
        // rolling rather than as a spin rate someone picked by eye.
        const { axle, radius } = g.userData as { axle: THREE.Vector3; radius: number };
        if (!restQuat.current.has(g)) restQuat.current.set(g, g.quaternion.clone());
        g.quaternion.copy(restQuat.current.get(g)!)
          .multiply(spinQuat.setFromAxisAngle(axle, travelled / radius));
      }
    }

    // --- four-legged gait ---
    // The lab charted `leg_upper`/`leg_lower` on all four legs of every
    // horse; propRig splits them into `leg_upper#0..3` ordered front-to-back
    // then left-to-right. A horse walks on DIAGONAL pairs, so legs 0 and 3
    // share a phase and 1 and 2 share the opposite one — that pairing is
    // what stops it looking like a pantomime hobby-horse.
    gait.current = stepGait(gait.current, dt, gaitSpeed, rig.parts);
    const amp = gaitSpeed > 0.05 ? Math.min(0.55, 0.18 + gaitSpeed * 0.32) : 0.05;
    if (gaitSpeed > 0.01 || rig.parts['leg_upper#0']) {
      for (let i = 0; i < 4; i++) {
        const phase = gait.current + (i === 0 || i === 3 ? 0 : Math.PI);
        const swing = Math.sin(phase) * amp;
        const upper = rig.parts[`leg_upper#${i}`];
        if (upper) {
          if (!rest.current.has(upper)) rest.current.set(upper, upper.rotation.x);
          upper.rotation.x = rest.current.get(upper)! + swing;
        }
        const lower = rig.parts[`leg_lower#${i}`];
        if (lower) {
          if (!rest.current.has(lower)) rest.current.set(lower, lower.rotation.x);
          // the lower leg trails the upper and only ever folds one way
          lower.rotation.x = rest.current.get(lower)! + Math.max(0, Math.sin(phase - 0.7)) * amp * 0.8;
        }
      }
      // head dips while grazing, lifts while moving; tail always swishes
      const head = rig.parts.head;
      if (head) {
        if (!rest.current.has(head)) rest.current.set(head, head.rotation.x);
        const graze = gaitSpeed < 0.05 ? 0.45 + Math.sin(t.current * 0.6) * 0.2 : 0;
        head.rotation.x = rest.current.get(head)! + graze;
      }
      const tail = rig.parts.tail;
      if (tail) {
        if (!rest.current.has(tail)) rest.current.set(tail, tail.rotation.y);
        tail.rotation.y = rest.current.get(tail)! + Math.sin(t.current * 2.4) * 0.3;
      }
    }

    // --- two-horse cart team (oc6095b3, the merchant's yoked pair): the lab
    // named each leg explicitly per horse (horse_L_leg_FL_upper, …) instead
    // of the generic leg_upper/leg_lower a standalone horse rig collapses
    // into four numbered clusters, so the block above never matches it —
    // found investigating a reported "cart horses don't animate" bug.
    // Reuses the exact same diagonal-trot math (FL+BR share a phase, FR+BL
    // the opposite one), just addressed by name instead of index, and both
    // horses share ONE gait clock since they're yoked to the same tow-bar
    // and would look wrong stepping out of sync with each other — the clock
    // the block above steps by, moved on once above (stepGait).
    if (rig.parts['horse_L_leg_FL_upper']) {
      const DIAG: [string, number][] = [['FL', 0], ['BR', 0], ['FR', Math.PI], ['BL', Math.PI]];
      for (const side of ['horse_L', 'horse_R']) {
        for (const [leg, offset] of DIAG) {
          const phase = gait.current + offset;
          const swing = Math.sin(phase) * amp;
          const upper = rig.parts[`${side}_leg_${leg}_upper`];
          if (upper) {
            if (!rest.current.has(upper)) rest.current.set(upper, upper.rotation.x);
            upper.rotation.x = rest.current.get(upper)! + swing;
          }
          const lower = rig.parts[`${side}_leg_${leg}_lower`];
          if (lower) {
            if (!rest.current.has(lower)) rest.current.set(lower, lower.rotation.x);
            lower.rotation.x = rest.current.get(lower)! + Math.max(0, Math.sin(phase - 0.7)) * amp * 0.8;
          }
        }
        const head = rig.parts[`${side}_head`];
        if (head) {
          if (!rest.current.has(head)) rest.current.set(head, head.rotation.x);
          const graze = gaitSpeed < 0.05 ? 0.4 + Math.sin(t.current * 0.6 + (side === 'horse_R' ? 1.3 : 0)) * 0.18 : 0;
          head.rotation.x = rest.current.get(head)! + graze;
        }
        // each tail swishes as a standalone horse's does, the right one a beat ahead (rigParts.ts names them)
        const tail = rig.parts[`${side}_tail`];
        if (tail) {
          if (!rest.current.has(tail)) rest.current.set(tail, tail.rotation.y);
          tail.rotation.y = rest.current.get(tail)! + Math.sin(t.current * 2.4 + (side === 'horse_R' ? 1.3 : 0)) * 0.3;
        }
      }
    }
  });

  return rig && <primitive object={rig.group} />;
}
