'use client';
// M · The set you are building, standing on the bench.
//
// The parts already set are solid. The NEXT one is a gold wireframe hanging
// exactly where it will go — the same plan-then-substance language the
// construction sites use (J47/J48), because it is the same idea at a smaller
// scale: you can see the shape of what is coming before you commit to it.
// Everything after that is not drawn at all; a build you can already see the
// end of is not a build.
//
// Modules already finished stay standing beside the one in hand, so a
// ten-module castle accumulates in front of you rather than replacing itself.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { layOut, type Build } from '@/game/data/builds';
import { LIGHTS } from '@/game/data/lights';
import { useGameStore } from '@/game/store/gameStore';
import { isBuilt, isHomeBuilding } from '@/game/types';
import { painted } from '@/lib/paint';
import { UNIT } from '@/lib/scale';
import { MODULE_HEIGHT, SET_PLANS, loadModuleParts, locateStep, type BuildPart, type ModulePlan } from '@/lib/setBuild';
import { Laid } from './Piece';
import Shine from './Shine';

/** how far in front of the workbench the assembly stands */
const BENCH_OFFSET = 1.9;
/** modules already finished line up beside the one being worked */
const MODULE_SPACING = 2.4;
/** the plate that each of them is built on, rather than on the grass */
const BASE: Build = { unit: UNIT, of: [{ what: 'slim/36_l303200', at: [0, 0, 0], turn: 1, colour: '#6a4a2a' }] };
const BASE_HIGH = layOut(BASE).size[1];
const GHOST_COLOR = '#e8c141';
/** G-14a · Richard's help brick: red and solid, flashing where the next piece goes */
const HELP_COLOR = '#ff2a1a';

/** one module of a set: its first `upto` parts solid, and, if asked for, the next one's plan — or (G-14a, `help`)
 *  Richard's red brick flashing there (JailModel.tsx); and (G-14b, `paint`) the parts it names in the colour it gives */
export function ModuleView({ module, upto, ghost, help = false, paint }: {
  module: ModulePlan; upto: number; ghost: boolean; help?: boolean; paint?: Readonly<Record<string, THREE.Color>>;
}) {
  const [parts, setParts] = useState<BuildPart[] | null>(null);
  const wire = useRef<THREE.Group>(null);

  useEffect(() => {
    let alive = true;
    loadModuleParts(module.asset, module).then((p) => { if (alive) setParts(p); });
    return () => { alive = false; };
  }, [module]);

  // the solid, already-set pieces
  const solid = useMemo(() => {
    if (!parts) return null;
    const g = new THREE.Group();
    for (let i = 0; i < Math.min(upto, parts.length); i++) {
      const color = paint?.[parts[i].name];
      const part = parts[i].object.clone();
      g.add(color ? painted(part, color) : part);
    }
    return g;
  }, [parts, upto, paint]);

  // the piece in hand, as a plan
  const next = useMemo(() => {
    if (!parts || !ghost || upto >= parts.length) return null;
    const g = parts[upto].object.clone();
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const color = help ? HELP_COLOR : GHOST_COLOR;
      mesh.material = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.55,
        wireframe: !help,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      });
      mesh.castShadow = false;
    });
    return g;
  }, [parts, upto, ghost, help]);

  // a slow pulse on the plan, so the eye finds the next piece straight away — the help brick flashes, at its own size
  useFrame(({ clock }) => {
    const w = wire.current;
    if (!w) return;
    const t = clock.getElapsedTime();
    if (!help) w.scale.setScalar(1 + Math.sin(t * 3) * 0.012);
    else if (next) {
      const opacity = 0.45 + 0.4 * Math.sin(t * 6);
      next.traverse((o) => { if ((o as THREE.Mesh).isMesh) ((o as THREE.Mesh).material as THREE.Material).opacity = opacity; });
    }
  });

  if (!parts) return null;
  return (
    <group>
      {solid && <primitive object={solid} />}
      {next && <group ref={wire}><primitive object={next} /></group>}
    </group>
  );
}

export default function WorkshopBench() {
  const workshop = useGameStore((s) => s.workshop);
  const buildings = useGameStore((s) => s.buildings);
  const destination = useGameStore((s) => s.destination);

  const bench = useMemo(
    () => buildings.find((b) => b.type === 'workbench' && isBuilt(b) && isHomeBuilding(b)) ?? null,
    [buildings],
  );
  if (!workshop || !bench || destination) return null;
  const plan = SET_PLANS[workshop.setNum];
  const at = locateStep(workshop.setNum, workshop.step);
  if (!plan || !at) return null;

  // the bench faces its own rotation; the assembly stands off its front
  const yaw = (bench.rot * Math.PI) / 2;
  const fx = -Math.sin(yaw) * BENCH_OFFSET;
  const fz = -Math.cos(yaw) * BENCH_OFFSET;

  return (
    <group position={[bench.x + fx, bench.y ?? 0, bench.z + fz]} rotation-y={yaw}>
      {plan.modules.map((m, i) => {
        if (i > at.module) return null; // not started — nothing to show yet
        const done = i < at.module;
        // finished modules stand off to the side, oldest furthest out
        const x = done ? -(at.module - i) * MODULE_SPACING : 0;
        return (
          <group key={i} position={[x, 0, 0]} scale={done ? 0.75 : 1}>
            <Suspense fallback={null}><Laid build={BASE} /></Suspense>
            <group position-y={BASE_HIGH}>
              <ModuleView
                module={m}
                upto={done ? m.steps.length : at.step}
                ghost={!done}
              />
            </group>
          </group>
        );
      })}
      <Shine light={LIGHTS.workbench} position={[0, MODULE_HEIGHT + 0.6, 0.8]} />
    </group>
  );
}
