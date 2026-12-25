'use client';
// What stands about in a room or a place, drawn from its list (game/data/dressing.ts).
import { Suspense, type ReactNode } from 'react';
import { MADE, MODELS, isMade, type MadeName, type SetDown, type ThingName } from '@/game/data/dressing';
import type { Size } from '@/game/types';
import Piece from './Piece';
import PropModel from './PropModel';
import { ToolRail, WeaponRail } from './Rail';
import Torch from './Torch';

/** a box standing on the ground, as large as the thing it is all or a part of */
function Block({ size: [w, h, d], x = 0, y = 0, z = 0, color, roughness = 0.9 }: {
  size: Size; x?: number; y?: number; z?: number; color: string; roughness?: number;
}) {
  return (
    <mesh position={[x, y + h / 2, z]} castShadow receiveShadow>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial color={color} roughness={roughness} />
    </mesh>
  );
}

const STRAW = '#c9a544';

/** a board on four legs */
function Board({ size: [w, h, d], thick }: { size: Size; thick: number }) {
  const [x, z] = [w / 2 - 0.1, d / 2 - 0.12];
  return (
    <>
      <Block size={[w, thick, d]} y={h - thick} color="#6b4526" />
      {[[-x, -z], [x, -z], [-x, z], [x, z]].map(([lx, lz], i) => (
        <Block key={i} size={[0.1, h - thick, 0.1]} x={lx} z={lz} color="#4a2f1b" />
      ))}
    </>
  );
}

const MAKERS: Record<MadeName, (size: Size) => ReactNode> = {
  crest: () => <Piece type="banner" />,
  torch: () => <Torch />,
  dais: (size) => <Block size={size} color="#8b8b90" roughness={1} />,
  table: (size) => <Board size={size} thick={0.09} />,
  bench: (size) => <Board size={size} thick={0.07} />,
  hay: (size) => <Block size={size} color={STRAW} roughness={1} />,
  pallet: (size) => <Block size={size} color={STRAW} roughness={1} />,
  weaponRail: ([width]) => <WeaponRail width={width} />,
  toolRail: ([width]) => <ToolRail width={width} />,
};

function Thing({ what }: { what: ThingName }) {
  return isMade(what) ? MAKERS[what](MADE[what]) : <PropModel url={MODELS[what].model} />;
}

/** all of a list, each where it was set down */
export default function Dressing({ of }: { of: readonly SetDown[] }) {
  return of.map(({ what, x, y = 0, z, yaw = 0, mirrored }, i) => (
    <group key={i} position={[x, y, z]} rotation-y={yaw} scale-x={mirrored ? -1 : 1}>
      <Suspense fallback={null}><Thing what={what} /></Suspense>
    </group>
  ));
}
