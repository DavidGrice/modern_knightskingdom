'use client';
// A siege engine, which moves as whoever works it has it move (game/engines.ts). It is the model of its piece of the
// catalogue, as PropModel draws that, with a turret, an arm and a load that go by themselves.
import { Suspense, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { BUILDABLE_BY_ID, heightOf } from '@/game/data/buildables';
import { turnToLook } from '@/game/data/fronts';
import type { EngineAtWork } from '@/game/engines';
import { movesOf, poseEngine } from './engineInView';
import { useNormalizedProp } from './PropModel';
import { useWorldFrame } from './useWorldFrame';

export default function Engine({ type, work, position = [0, 0, 0], yaw = 0, scale = 1 }: {
  type: string;
  /** the engine as it is worked, if anybody works it now */
  work: () => EngineAtWork | undefined;
  position?: [number, number, number];
  /** how far its model is turned as it stands */
  yaw?: number;
  scale?: number;
}) {
  const model = useNormalizedProp(BUILDABLE_BY_ID[type].model!, heightOf(type));
  const [instance, moves] = useMemo(() => {
    const copy = model.clone(true);
    return [copy, movesOf(type, copy)] as const;
  }, [type, model]);
  const root = useRef<THREE.Group>(null);
  const worked = useRef(false); // (one that nobody works has nothing to do, frame after frame)
  useWorldFrame(() => {
    const e = work();
    if (!root.current || (!e && !worked.current)) return;
    worked.current = !!e;
    root.current.rotation.y = yaw + poseEngine(type, moves, e);
  });
  return <group ref={root} position={position} rotation-y={yaw} scale={scale}><primitive object={instance} /></group>;
}

/** One that is no placed piece, but was brought along and set up (game/foesEngines.ts) */
export function SetUpEngine({ engine }: { engine: EngineAtWork }) {
  const { type, x, y, z, stands, scale } = engine;
  return (
    <Suspense fallback={null}>
      <Engine type={type} work={() => engine} position={[x, y, z]} yaw={turnToLook(type, stands)} scale={scale} />
    </Suspense>
  );
}
