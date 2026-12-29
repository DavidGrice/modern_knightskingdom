'use client';
// What stands about in a room or a place, drawn from its list (game/data/dressing.ts).
import { Suspense, type ReactNode } from 'react';
import { DoubleSide } from 'three';
import { MADE, MODELS, isMade, type MadeName, type SetDown } from '@/game/data/dressing';
import type { Size } from '@/game/types';
import { OpeningProp } from './MovingPieces';
import Piece from './Piece';
import PropModel from './PropModel';
import { ToolRail, WeaponRail } from './Rail';
import ShotPile from './ShotPile';
import { Tent } from './Tents';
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

const STRAW = '#c9a544', STONE = '#6b6b72';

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

/** a round post with a cap, for a flag to stand on */
function Post({ size: [, h, across] }: { size: Size }) {
  const cap = 0.18, shaft = h - cap;
  return (
    <>
      <mesh position-y={shaft / 2} castShadow receiveShadow>
        <cylinderGeometry args={[across / 2 - 0.03, across / 2 + 0.03, shaft, 14]} />
        <meshStandardMaterial color={STONE} roughness={1} />
      </mesh>
      <mesh position-y={h - cap / 2} castShadow receiveShadow>
        <cylinderGeometry args={[across / 2 + 0.13, across / 2 + 0.13, cap, 14]} />
        <meshStandardMaterial color={STONE} roughness={1} />
      </mesh>
    </>
  );
}

/** a strip of cloth on a pole */
function Pennant({ size: [, h], color }: { size: Size; color?: string }) {
  return (
    <>
      <mesh position-y={h / 2} castShadow>
        <cylinderGeometry args={[0.05, 0.06, h, 6]} />
        <meshStandardMaterial color="#6b4a2a" roughness={1} />
      </mesh>
      <mesh position={[0.4, h - 0.4, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[0.8, 0.5]} />
        <meshStandardMaterial color={color} side={DoubleSide} />
      </mesh>
    </>
  );
}

const MAKERS: Record<MadeName, (size: Size, colour?: string) => ReactNode> = {
  crest: () => <Piece type="banner" />,
  torch: () => <Torch />,
  dais: (size) => <Block size={size} color="#8b8b90" roughness={1} />,
  table: (size) => <Board size={size} thick={0.09} />,
  bench: (size) => <Board size={size} thick={0.07} />,
  hay: (size) => <Block size={size} color={STRAW} roughness={1} />,
  pallet: (size) => <Block size={size} color={STRAW} roughness={1} />,
  weaponRail: ([width]) => <WeaponRail width={width} />,
  toolRail: ([width]) => <ToolRail width={width} />,
  plinth: (size) => <Block size={size} color={STONE} roughness={1} />,
  pennant: (size, colour) => <Pennant size={size} color={colour} />,
  tent: (_, colour) => <Tent color={colour} />,
  shot: () => <ShotPile />,
  ringWall: (size) => <Block size={size} color={STONE} roughness={1} />,
  post: (size) => <Post size={size} />,
  sill: (size) => <Block size={size} color={STONE} roughness={1} />,
};

/** all of a list, each where it was set down */
export default function Dressing({ of }: { of: readonly SetDown[] }) {
  // (each goes by what it is and where: what is left of a list as something of it is taken away stays the same)
  return of.map(({ what, x, y = 0, z, yaw = 0, mirrored, colour, open }) => (
    <group key={`${what} ${x} ${y} ${z}`} position={[x, y, z]} rotation-y={yaw} scale-x={mirrored ? -1 : 1}>
      <Suspense fallback={null}>
        {isMade(what) ? MAKERS[what](MADE[what], colour)
          : open === undefined ? <PropModel url={MODELS[what].model} /> : <OpeningProp url={MODELS[what].model} open={open} />}
      </Suspense>
    </group>
  ));
}
