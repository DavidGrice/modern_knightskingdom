'use client';
// The Queen's Gardens (game/gardens/): their lawn and hills, all that is laid of bricks there, and the maze of the day. (Their
// flags and torches are with whatever else stands about in a world: game/scenery.ts.)
import { Suspense, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { floorsOf } from '@/game/brickwork/solid';
import { LAND_ENDS, LAND_HALF, landAt, wayInX, WOODS } from '@/game/gardens/land';
import { mazeOf } from '@/game/gardens/maze';
import { FOUNTAIN, GROUNDS, hedges, MAZE, METRES, POOL } from '@/game/gardens/plan';
import { originalLook } from '@/game/data/minifigs';
import { meshesOf } from '@/lib/meshesOf';
import { theGardens } from '@/game/ownPlaces';
import { useGameStore } from '@/game/store/gameStore';
import { useRig } from '../character/useRig';
import Brickwork from '../world/Brickwork';
import { InstancedProp } from '../world/InstancedProps';
import { useRippleTexture } from '../world/useRippleTexture';
import { useWorldFrame } from '../world/useWorldFrame';
import { Land, Levels, Plain } from './Land';
import Track from './Track';
import Water from './Water';

/** a side of a square of the land's mesh (metres) */
const FINE = 2.5;
const { stud: STUD, plate: PLATE } = METRES;

/** what falls from the upper bowl of the fountain into the lower one, and from that into the basin */
function Falls() {
  const water = useRippleTexture('/assets/textures/water/spr203_64x128.png');
  water.repeat.set(9, 1);
  useWorldFrame((_, dt) => { water.offset.y += dt * 0.7; });
  return (
    <group position={[FOUNTAIN.x * STUD, 0, FOUNTAIN.z * STUD]}>
      {[[2.05, 2.9, 32.5, 21.6], [5.3, 6.3, 21.5, 4]].map(([above, below, from, to]) => (
        <mesh key={from} position-y={(from + to) / 2 * PLATE}>
          <cylinderGeometry args={[above * STUD, below * STUD, (from - to) * PLATE, 28, 1, true]} />
          <meshStandardMaterial map={water} color="#c6eaf2" roughness={0.3} transparent opacity={0.45} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

const KING = originalLook('King Leo', 'minifigkingleo00');
const MARBLE = new THREE.MeshStandardMaterial({ color: '#c9c6bb', roughness: 0.8, side: THREE.DoubleSide });

/** King Leo in stone, over the heads of whoever finds him: twice as large as life. */
function Statue() {
  const rig = useRig(KING);
  const king = useMemo(() => {
    if (!rig) return null;
    for (const mesh of meshesOf(rig.group)) mesh.material = MARBLE;
    return rig.group;
  }, [rig]);
  return king && <primitive object={king} name="the King in stone" position={[MAZE.x * STUD, 10.5 * PLATE, MAZE.z * STUD]} scale={2} />;
}

/** where the way in begins, and the way it goes over the hills */
const GATE = (GROUNDS.z + GROUNDS.d) * STUD, wayIn = (along: number): [number, number] => [wayInX(GATE + along), GATE + along];

/** `ground`: is given what holds the ground there (useVisitedGround) */
export default function QueensGardens({ ground }: { ground?: Ref<THREE.Group> }) {
  const day = useGameStore((s) => s.dayCount);
  const laid = theGardens(), walks = useMemo(() => floorsOf(laid), [laid]), maze = useMemo(() => hedges(mazeOf(day)), [day]);
  return (
    <>
      <group name="ground" ref={ground}>
        <Land half={LAND_HALF} fine={FINE} heightAt={landAt} />
        <Levels of={walks} />
      </group>
      <Plain half={LAND_HALF} y={LAND_ENDS} />
      <Track middle={wayIn} long={LAND_HALF - GATE} heightAt={landAt} />
      <Brickwork of={laid} />
      <group name="the maze">
        <Suspense fallback={null}>
          <Brickwork of={maze.stand} />
          <Brickwork of={maze.sink} />
        </Suspense>
      </group>
      <Water at={[FOUNTAIN.x * STUD, 4 * PLATE, FOUNTAIN.z * STUD]} w={26 * STUD} />
      <Water at={[(POOL.x + POOL.w / 2) * STUD, 2 * PLATE, (POOL.z + POOL.d / 2) * STUD]} w={(POOL.w - 4) * STUD} d={(POOL.d - 4) * STUD} />
      <Falls />
      <Statue />
      <Suspense fallback={null}>
        <InstancedProp url="/assets/props/scenery/l347100.glb" nodes={WOODS.tall} />
        <InstancedProp url="/assets/props/scenery/l243500.glb" nodes={WOODS.low} />
      </Suspense>
    </>
  );
}
