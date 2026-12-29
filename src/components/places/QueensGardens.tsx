'use client';
// The Queen's Gardens (game/gardens/): their lawn and hills, all that is laid of bricks there, and the maze of the day.
import { Suspense, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { floorsOf } from '@/game/brickwork/solid';
import { LAND_HALF, landAt, wayInX, WOODS } from '@/game/gardens/land';
import { mazeOf } from '@/game/gardens/maze';
import { DRESSING, FOUNTAIN, gardens, GROUNDS, hedges, MAZE, METRES, POOL } from '@/game/gardens/plan';
import { originalLook } from '@/game/data/minifigs';
import { meshesOf } from '@/lib/meshesOf';
import { mulberry32 } from '@/lib/rng';
import type { Brick } from '@/game/data/builds';
import { useGameStore } from '@/game/store/gameStore';
import { useRig } from '../character/useRig';
import Brickwork from '../world/Brickwork';
import Dressing from '../world/Dressing';
import { InstancedProp } from '../world/InstancedProps';
import { GRASS } from '../world/grass';
import { useRippleTexture } from '../world/useRippleTexture';
import { useWorldFrame } from '../world/useWorldFrame';

/** a side of a square of the land's mesh, and of the ground that the picture of grass covers once (metres) */
const FINE = 2.5, PICTURE = 70;

/** The ground itself, which people stand on: the land in grass, and under the walks something nobody sees. */
function Ground({ floors }: { floors: readonly Brick[] }) {
  const land = useMemo(() => {
    const cells = Math.round(2 * LAND_HALF / FINE), g = new THREE.PlaneGeometry(2 * LAND_HALF, 2 * LAND_HALF, cells, cells).rotateX(-Math.PI / 2);
    const at = g.getAttribute('position'), picture = g.getAttribute('uv');
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), z = at.getZ(i);
      at.setY(i, landAt(x, z));
      picture.setXY(i, x / PICTURE, -z / PICTURE);
    }
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }, []);
  const walks = useMemo(() => {
    const corners = floorsOf(floors).flatMap(({ x0, z0, x1, z1, y }) => [x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0]);
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  }, [floors]);
  useEffect(() => () => land.dispose(), [land]);
  useEffect(() => () => walks.dispose(), [walks]);
  return (
    <>
      <mesh geometry={land} material={GRASS} receiveShadow castShadow />
      <mesh geometry={walks} visible={false} />
    </>
  );
}

const { stud: STUD, plate: PLATE } = METRES;

/** Still water in a basin of bricks: a rectangle of it, or a round one. */
function Water({ x, z, up, w, d = 0 }: { x: number; z: number; up: number; w: number; d?: number }) {
  const ripple = useRippleTexture();
  ripple.repeat.set(w * STUD / 4, (d || w) * STUD / 4);
  useWorldFrame((_, dt) => {
    ripple.offset.x += dt * 0.012;
    ripple.offset.y += dt * 0.005;
  });
  return (
    <mesh position={[x * STUD, up * PLATE, z * STUD]} rotation-x={-Math.PI / 2} receiveShadow>
      {d ? <planeGeometry args={[w * STUD, d * STUD]} /> : <circleGeometry args={[w * STUD / 2, 40]} />}
      <meshStandardMaterial map={ripple} color="#7fd0dd" roughness={0.3} metalness={0.1} transparent opacity={0.8} />
    </mesh>
  );
}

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

/** what the way in is trodden of: earth, darker in the two ruts and where the grass begins */
const EARTH = new THREE.Color('#b99c63'), RUT = new THREE.Color('#9c8050'), VERGE = new THREE.Color('#8f9a45');

/** The way in over the hills, as broad as two carts: a strip that lies on the ground, too thin to be felt. */
function WayIn() {
  const road = useMemo(() => {
    const across = 12, from = (GROUNDS.z + GROUNDS.d) * STUD, step = 1.5, along = Math.floor((LAND_HALF - from) / step), broad = 2.9, rnd = mulberry32(3);
    const g = new THREE.PlaneGeometry(1, 1, across, along), at = g.getAttribute('position'), hue = new THREE.Color(), colours: number[] = [];
    for (let row = 0, i = 0; row <= along; row++) {
      const z = from + row * step, edges = [0, 1].map(() => 0.88 + rnd() * 0.3);
      for (let k = 0; k <= across; k++, i++) {
        const u = k / across * 2 - 1, x = wayInX(z) + u * broad * edges[u < 0 ? 0 : 1];
        at.setXYZ(i, x, landAt(x, z) + 0.04, z);
        const rut = Math.max(0, 1 - Math.abs(Math.abs(u) - 0.42) / 0.17), verge = THREE.MathUtils.smoothstep(Math.abs(u), 0.75, 1);
        hue.copy(EARTH).lerp(RUT, rut * 0.8 + rnd() * 0.2).lerp(VERGE, verge * 0.8).toArray(colours, i * 3);
      }
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }, []);
  useEffect(() => () => road.dispose(), [road]);
  return <mesh geometry={road} receiveShadow><meshLambertMaterial vertexColors polygonOffset polygonOffsetFactor={-2} side={THREE.DoubleSide} /></mesh>;
}

export default function QueensGardens() {
  const day = useGameStore((s) => s.dayCount);
  const laid = useMemo(gardens, []), maze = useMemo(() => hedges(mazeOf(day)), [day]);
  return (
    <>
      <group name="ground"><Ground floors={laid} /></group>
      <WayIn />
      <Brickwork of={laid} />
      <group name="the maze">
        <Brickwork of={maze.stand} />
        <Brickwork of={maze.sink} />
      </group>
      <Dressing of={DRESSING} />
      <Water x={FOUNTAIN.x} z={FOUNTAIN.z} up={4} w={26} />
      <Water x={POOL.x + POOL.w / 2} z={POOL.z + POOL.d / 2} up={2} w={POOL.w - 4} d={POOL.d - 4} />
      <Falls />
      <Statue />
      <Suspense fallback={null}>
        <InstancedProp url="/assets/props/scenery/l347100.glb" nodes={WOODS.tall} />
        <InstancedProp url="/assets/props/scenery/l243500.glb" nodes={WOODS.low} />
      </Suspense>
    </>
  );
}
