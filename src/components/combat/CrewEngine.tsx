'use client';
// The engine of a siege crew's man, where it was set up, turned the way he turns it (game/enemyAi/siegeEngine.ts).
import { Suspense, useRef } from 'react';
import type { Group } from 'three';
import type { EnemyData } from '@/game/combat';
import type { MannedEngine } from '@/game/crew';
import { BUILDABLE_BY_ID, heightOf, labAssetId } from '@/game/data/buildables';
import { engineId } from '@/game/enemyAi/siegeEngine';
import { figureTurn } from '@/game/facing';
import PropModel from '../world/PropModel';
import RiggedProp from '../world/RiggedProp';
import { useGroundY } from '../world/useGround';
import { useWorldFrame } from '../world/useWorldFrame';

export default function CrewEngine({ data, engine }: { data: EnemyData; engine: MannedEngine }) {
  const group = useRef<Group>(null);
  const groundY = useGroundY();
  useWorldFrame(() => { if (group.current) group.current.rotation.y = figureTurn(engine.yaw); });
  const { type, x, z } = engine, height = heightOf(type);
  return (
    <group ref={group} position={[x, groundY(data.world, x, z), z]} rotation-y={figureTurn(engine.yaw)}>
      <Suspense fallback={null}>
        <RiggedProp
          assetId={labAssetId(type)}
          height={height}
          buildingId={engineId(data.id)}
          fallback={<PropModel url={BUILDABLE_BY_ID[type].model!} height={height} />}
        />
      </Suspense>
    </group>
  );
}
