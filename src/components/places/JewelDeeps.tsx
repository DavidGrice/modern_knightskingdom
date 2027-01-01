'use client';
// The Jewel Deeps (game/deeps/): the quarry and its hill, the mine under that, and what shines, flies and turns there.
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundIn, hollowAt } from '@/game/brickwork/rock';
import { floorsOf } from '@/game/brickwork/solid';
import { OF_STONE, STONES, type Stone } from '@/game/crafting/jewels';
import type { Brick } from '@/game/data/builds';
import { CRYSTAL_LIGHTS } from '@/game/data/lights';
import { drawnAt, urlOf, type ModelFile } from '@/game/data/modelSizes';
import { LAND, landAt, onMesh, OVER, PATH_LONG, pathAt, SHAFT, wayInX, WOODS, YARD } from '@/game/deeps/land';
import {
  CART_UP, CARTS, CHAMBERS, heightOf, LAKE, openLand, partOf, PLATE, SORTING, STUD, TORCHES, TOWER, underAt, upOf,
} from '@/game/deeps/plan';
import { skyLight, worldEnv } from '@/game/env';
import { theDeeps } from '@/game/ownPlaces';
import { LOTS } from '@/game/realm/plan';
import { groupBy } from '@/lib/groupBy';
import { loadRiggedProp } from '@/lib/propRig';
import { mulberry32 } from '@/lib/rng';
import { UNIT } from '@/lib/scale';
import Brickwork from '../world/Brickwork';
import { InstancedProp, type InstancedNode } from '../world/InstancedProps';
import LabFlame from '../world/LabFlame';
import { useProp } from '../world/PropModel';
import Shine from '../world/Shine';
import { useWorldFrame } from '../world/useWorldFrame';
import Bats, { type Flight } from './Bats';
import { CRYSTAL, glowing } from './Crystals';
import { Land, Levels, Plain, type Level } from './Land';
import LooseJewels from './LooseJewels';
import Track from './Track';
import Water from './Water';

const heightAt = (x: number, z: number): number => landAt(x / STUD, z / STUD);
/** which cells of the land are of a piece with the mine's floors, and which are the hill over them; at the shaft there are none */
const cellAt = (v: number): number => Math.round(v / STUD);
const isOver = (x: number, z: number): boolean => x >= OVER.x && x < OVER.x + OVER.w && z >= OVER.z && z < OVER.z + OVER.d;
const onLand = (x: number, z: number): boolean => !isOver(cellAt(x), cellAt(z));
const overMine = (x: number, z: number): boolean => isOver(cellAt(x), cellAt(z)) && !openLand(cellAt(x), cellAt(z));

/** where the way in begins, and the way it goes */
const FROM = (YARD.z + YARD.d - 4) * STUD, wayIn = (along: number): [number, number] => [wayInX((FROM + along) / STUD) * STUD, FROM + along];
/** the path up the hill, from where it has come out of the way in (studs) */
const BRANCHES = Array.from({ length: Math.ceil(PATH_LONG) }, (_, i) => i).find((along) => { const [x, z] = pathAt(along); return Math.abs(x - wayInX(z)) * STUD > 2.2; })!;
const upTheHill = (along: number): [number, number] => { const [x, z] = pathAt(BRANCHES + along / STUD); return [x * STUD, z * STUD]; };
/** how high the land is there as its mesh has it, which a way lies on */
const lies = (x: number, z: number): number => onMesh(x / STUD, z / STUD);
/** ...and the path a finger's breadth higher, for where the two meet one of them has to lie on top */
const liesOver = (x: number, z: number): number => lies(x, z) + 0.02;

const POLE = drawnAt('castle_accessories/04_l395700', UNIT), GEM = urlOf('castle_accessories/00_l3015300');
const POLES: InstancedNode[] = TORCHES.map(([x, z, course]) => ({ x: x * STUD, y: heightOf(course), z: z * STUD, yaw: 0, scale: 1, color: '#4a3626' }));

/** the light of the crystals: of two of their clusters in each chamber */
const CRYSTALS_SHINE = STONES.flatMap((stone) => {
  const { x, z, floor, rx } = CHAMBERS[stone];
  return [-0.35, 0.4].map((off) => ({ light: CRYSTAL_LIGHTS[stone], at: [(x + rx * off) * STUD, heightOf(floor) + 1.9, (z - 4) * STUD] as const }));
});

/** What lies in a box of the crates' size, whose middle and foot are given (studs, and plates up): jewels, heaped up. */
function heaped(jewels: readonly Stone[], [x, up, z]: readonly [number, number, number], turn: number, seed: number): InstancedNode[] {
  const rnd = mulberry32(seed);
  return Array.from({ length: 26 }, (_, i): InstancedNode => {
    const layer = Math.floor(i / 10), a = (rnd() - 0.5) * (2.1 - layer * 0.5), b = (rnd() - 0.5) * (3 - layer * 0.7), [u, v] = turn % 2 ? [b, a] : [a, b];
    return { x: (x + u) * STUD, y: (up + 3.2 + layer * 1.5) * PLATE, z: (z + v) * STUD, yaw: rnd() * 6, scale: 0.8 + rnd() * 0.5, color: OF_STONE[jewels[i % jewels.length]].colour };
  });
}
/** those in the carts, and those that have been sorted */
const LOADS: InstancedNode[] = [
  ...CARTS.flatMap(({ x, z, course, turn, jewels }, i) => heaped(jewels, [x, upOf(course) + CART_UP, z], turn, 61 + i)),
  ...STONES.flatMap((stone, i) => heaped([stone], [SORTING.x + SORTING.crates[i], upOf(0) + SORTING.up, SORTING.z], 0, 71 + i)),
];

const IRON = '#3b3a37', ROPE = '#b59a63', WOOD = '#4a2f18';
/** the carts' wheels: round plates on their edges, as the original puts them under its own carts */
const WHEEL: ModelFile = 'cylindrical/08_l474000';
const WHEELS: InstancedNode[] = CARTS.flatMap(({ x, z, course, turn }) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([side, end]): InstancedNode => {
  const [u, v] = [side * 1.52, end * 1.4], [dx, dz] = turn % 2 ? [v, -u] : [u, v];
  return { x: (x + dx) * STUD, y: (upOf(course) + 1 + 2.5) * PLATE, z: (z + dz) * STUD, yaw: turn * Math.PI / 2, tip: -side * Math.PI / 2, scale: 1, color: IRON };
}));

/** One of the parts that a model of the original's is put together of (lib/propRig.ts), by itself, about its own middle. */
function Part({ model, part }: { model: string; part: string }) {
  const [own, setOwn] = useState<THREE.Group | null>(null);
  useEffect(() => {
    let alive = true;
    void loadRiggedProp(model).then((rig) => {
      const its = rig?.parts[part];
      if (!alive || !its) return;
      rig.group.updateWorldMatrix(true, true);
      const copy = its.clone(true);
      its.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
      copy.position.set(0, 0, 0);
      setOwn(copy);
    });
    return () => { alive = false; };
  }, [model, part]);
  return own && <primitive object={own} />;
}

/** The winding gear over the shaft: the wheel of one of the original's carts on an axle between the two beams, and the rope that
 *  a barrel hangs from, over the island: that is poles, end to end. */
const ROUND: ModelFile = 'cylindrical/00_l306200', RADIUS = 0.6;
const AXLE: InstancedNode[] = [-1, 1].map((side): InstancedNode => ({ x: side * 0.45 * STUD, y: 0, z: 0, yaw: 0, tip: -side * Math.PI / 2, scale: 1, color: WOOD }));
function Winding() {
  const barrel = useProp(urlOf('scenery/l248900')), own = useMemo(() => barrel.clone(true), [barrel]), swings = useRef<THREE.Group>(null), t = useRef(0);
  const axle = (TOWER.axle * PLATE), high = POLE.size[1], poles = Math.floor((axle - heightOf(LAKE.floor) - 2.4) / high);
  const rope = useMemo(() => Array.from({ length: poles }, (_, i): InstancedNode => ({ x: 0, y: -(i + 1) * high, z: 0, yaw: 0, scale: 1, color: ROPE })), [poles, high]);
  useWorldFrame((_, dt) => {
    t.current += dt;
    swings.current?.rotation.set(Math.sin(t.current * 0.7) * 0.006, 0, Math.sin(t.current * 0.53) * 0.008);
  });
  return (
    <group position={[TOWER.x * STUD, axle, TOWER.z * STUD]}>
      <Part model="oc4807" part="wheel_0" />
      <InstancedProp url={urlOf(ROUND)} painted nodes={AXLE} />
      <group ref={swings} position-z={RADIUS}>
        <InstancedProp url={POLE.model} painted nodes={rope} />
        <group position-y={-poles * high - 0.77}><primitive object={own} /></group>
      </group>
    </group>
  );
}

/** Air with light in it: the brighter the more of it one looks through, so that nobody sees where it ends, and fading to its foot. Little
 *  of it lies before the eyes of whoever stands in it (its farther side is near them), or all they see would be washed out. */
class BeamMaterial extends THREE.ShaderMaterial {
  constructor(foot: number, top: number, radius: number) {
    super({
      uniforms: { colour: { value: new THREE.Color() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
      vertexShader: /* glsl */`varying vec3 at; varying vec3 out_; varying float high;
void main() { vec4 v = modelViewMatrix * vec4( position, 1.0 ); at = v.xyz; out_ = normalMatrix * normal; high = position.y; gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */`uniform vec3 colour; varying vec3 at; varying vec3 out_; varying float high;
void main() { float through = abs( dot( normalize( out_ ), normalize( at ) ) ); gl_FragColor = vec4( colour * through * through * smoothstep( ${(1.2 * radius).toFixed(2)}, ${(3.5 * radius).toFixed(2)}, length( at ) ) * mix( 0.35, 1.0, smoothstep( ${foot.toFixed(2)}, ${top.toFixed(2)}, high ) ), 1.0 ); }`,
    });
  }
}

const SHINES = { x: TOWER.x * STUD, z: TOWER.z * STUD, top: heightOf(SHAFT.top), foot: heightOf(LAKE.floor) };
/** The daylight that falls through the shaft onto the island in the lake: as much of it as there is in the sky. This is the
 *  lamp, a light of three's own and always there: one of those more or less, and the shader of every material is made anew.
 *  It shines on nothing but the lake. (So it hangs there whether the mine is drawn or not: components/realm/Lands.tsx.) */
export function DayOnTheLake() {
  const lamp = useRef<THREE.SpotLight>(null), island = useMemo(() => new THREE.Object3D(), []);
  useWorldFrame(() => { lamp.current?.color.setRGB(...skyLight()); });
  return (
    <>
      <primitive object={island} position={[SHINES.x, SHINES.foot, SHINES.z]} />
      <spotLight ref={lamp} target={island} position={[SHINES.x, heightOf(9), SHINES.z]} intensity={260} distance={26} angle={0.5} penumbra={0.8} decay={2} />
    </>
  );
}
/** ...and this the light in the air */
function Beam() {
  const { x, z, top, foot } = SHINES, { beam, air } = useMemo(() => {
    const radius = SHAFT.w * 0.72 * STUD, beam = new THREE.CylinderGeometry(SHAFT.w * 0.46 * STUD, radius, top - foot, 32, 1, true).translate(0, (top + foot) / 2, 0);
    return { beam, air: new BeamMaterial(foot, top, radius) };
  }, [top, foot]);
  useEffect(() => () => { beam.dispose(); air.dispose(); }, [beam, air]);
  useWorldFrame(() => {
    air.uniforms.colour.value.setRGB(...skyLight()).multiplyScalar(0.42 * worldEnv.under);
  });
  return <mesh geometry={beam} material={air} position={[x, 0, z]} />;
}

/** Bats over the lake, and some that sleep on its roof. */
const FLIGHTS: Flight[] = [[-14, -12, 5, 0.62], [20, 14, 4, -0.7], [6, -4, 7.5, 0.5], [-4, 10, 3.2, -0.85]].map(([dx, dz, r, speed], i) => (
  { x: (LAKE.x + dx) * STUD, y: heightOf(LAKE.floor) + 4.2 + i * 0.5, z: (LAKE.z + dz) * STUD, r, speed }
));

/** What nobody sees from where they are is not drawn: the open from under the ground, and the mine from the open, but for its
 *  mouth, and for whoever looks down the shaft (from so many metres off). It is said here as well how far under the ground
 *  the camera is, and taken back when the place is left. */
const DOWN = 14;
function Parted({ open, deep }: { open: ReactNode; deep: ReactNode }) {
  const [inTheOpen, below] = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)], eye = useRef(new THREE.Vector3());
  useWorldFrame(({ camera }) => {
    if (!inTheOpen.current || !below.current) return;
    const { x, y, z } = inTheOpen.current.worldToLocal(camera.getWorldPosition(eye.current)), under = worldEnv.under = underAt(x, y, z);
    glowing(under);
    inTheOpen.current.visible = under < 1;
    below.current.visible = under > 0 || Math.hypot(x - TOWER.x * STUD, z - TOWER.z * STUD) < DOWN;
  });
  useEffect(() => () => { worldEnv.under = 0; }, []);
  return <><group ref={inTheOpen}>{open}</group><group ref={below}>{deep}</group></>;
}

const DARK = new THREE.MeshBasicMaterial({ color: '#050403', side: THREE.DoubleSide, fog: false });
/** where the mouth goes into that dark, which begins behind the rock of the quarry */
const INNER = -22;

/** What is behind the rock: nothing, and it is dark. (Between two bricks one would see the hill's grass through a crack as thin
 *  as a hair.) A box round all of the mine, open where the shaft and the mouth go through it, and seen from inside only. */
function Darkness() {
  const box = useMemo(() => {
    const [x0, x1, z0, z1, y0, y1] = [OVER.x + 1, OVER.x + OVER.w - 1, OVER.z + 1, INNER, heightOf(-20), heightOf(22)], shapes: THREE.BufferGeometry[] = [];
    const side = (corners: readonly (readonly [number, number, number])[]) => {
      const [a, b, c, d] = corners.map(([x, y, z]) => [x * STUD, y, z * STUD]);
      shapes.push(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d].flat(), 3)));
    };
    const level = (y: number, u0: number, u1: number, v0: number, v1: number) => side([[u0, y, v0], [u1, y, v0], [u1, y, v1], [u0, y, v1]]);
    const wall = (x: number, z: number, u: number, v: number, low = y0) => side([[x, low, z], [u, low, v], [u, y1, v], [x, y1, z]]);
    const [w0, w1, n0, n1] = [SHAFT.x - 1, SHAFT.x + SHAFT.w + 1, SHAFT.z - 1, SHAFT.z + SHAFT.d + 1], { x: mouth } = CHAMBERS.turning;
    level(y0, x0, x1, z0, z1);
    level(y1, x0, w0, z0, z1); level(y1, w1, x1, z0, z1); level(y1, w0, w1, z0, n0); level(y1, w0, w1, n1, z1);
    wall(x0, z0, x1, z0); wall(x0, z0, x0, z1); wall(x1, z0, x1, z1);
    wall(x0, z1, mouth - 9, z1); wall(mouth + 9, z1, x1, z1); wall(mouth - 9, z1, mouth + 9, z1, heightOf(13));
    return mergeGeometries(shapes)!;
  }, []);
  useEffect(() => () => box.dispose(), [box]);
  return <mesh geometry={box} material={DARK} />;
}
/** the same round the mouth, from there to the quarry: four sides, open at both ends */
const ROUND_THE_MOUTH = new THREE.BoxGeometry(18.2 * STUD, heightOf(11) + 0.2, (-1 - INNER) * STUD);
ROUND_THE_MOUTH.setDrawRange(0, 4 * 6); // (its sides come before its ends)

const NOTHING: readonly Brick[] = [];

/** the level strip from the end of the land to the edge of the place's square */
const Edge = () => <Plain half={LAND.half * STUD} y={0} to={LOTS['jewel-deeps'].halfX} />;
const Woods = () => (
  <Suspense fallback={null}>
    <InstancedProp url="/assets/props/scenery/l347100.glb" nodes={WOODS.tall} />
    <InstancedProp url="/assets/props/scenery/l243500.glb" nodes={WOODS.low} />
  </Suspense>
);

/** What there is of them to be seen from outside: the hill, with no hole in it, and what grows there. (The quarry and the mine take a
 *  moment to lay, and are only there while somebody is near: components/realm/Lands.tsx.) */
export function DeepsFromAfar({ ground }: { ground?: Ref<THREE.Group> }) {
  return (
    <>
      <group name="ground" ref={ground}>
        <Land half={LAND.half * STUD} fine={LAND.cell * STUD} heightAt={heightAt} />
        <Edge />
      </group>
      <Track middle={wayIn} long={(LAND.half - 6) * STUD - FROM} heightAt={lies} />
      <Woods />
    </>
  );
}

/** `ground` and `over`: are given what holds the ground there, and the hill that lies over the mine's (useVisitedGround) */
export default function JewelDeeps({ ground, over }: { ground?: Ref<THREE.Group>; over?: Ref<THREE.Group> }) {
  const { parts, levels, asleep, crystals } = useMemo(() => {
    const { rock, faces, floors, works, crystals } = theDeeps(), yard = floors.filter(({ at }) => at[2] > 0);
    return {
      crystals,
      parts: groupBy([...faces, ...floors, ...works], partOf),
      levels: [
        ...floorsOf(yard), ...groundIn(rock).map(({ x0, z0, x1, z1, course }): Level => ({ x0: x0 * STUD, z0: z0 * STUD, x1: x1 * STUD, z1: z1 * STUD, y: heightOf(course) })),
      ],
      asleep: [[-6, -120], [-8, -122], [31, -124], [28, -156], [-12, -150], [33, -126]].map(([x, z]): [number, number, number] => [x * STUD, heightOf(hollowAt(rock, x, z)![1]) - 0.02, z * STUD]),
    };
  }, []);
  return (
    <>
      <group name="ground" ref={ground}>
        <Land half={LAND.half * STUD} fine={LAND.cell * STUD} heightAt={heightAt} where={onLand} />
        <Edge />
        <Levels of={levels} />
      </group>
      <Brickwork of={parts.get('mouth') ?? NOTHING} />
      <mesh geometry={ROUND_THE_MOUTH} material={DARK} position={[CHAMBERS.turning.x * STUD, heightOf(11) / 2, (INNER - 1) / 2 * STUD]} />
      <Suspense fallback={null}>
        <InstancedProp url={POLE.model} painted nodes={POLES} />
        <InstancedProp url={urlOf(WHEEL)} painted nodes={WHEELS} />
        <InstancedProp url={GEM} look={CRYSTAL} nodes={LOADS} />
        {POLES.map(({ x, y, z }) => <LabFlame key={`${x} ${z}`} height={0.42} position={[x, y! + POLE.size[1], z]} />)}
        <Winding />
      </Suspense>
      <Parted
        open={(
          <>
            <group name="the hill over it" ref={over}>
              <Land half={LAND.half * STUD} fine={LAND.cell * STUD} heightAt={heightAt} where={overMine} />
            </group>
            <Track middle={wayIn} long={(LAND.half - 6) * STUD - FROM} heightAt={lies} />
            <Track middle={upTheHill} long={(PATH_LONG - BRANCHES) * STUD} heightAt={liesOver} broad={1.5} />
            <Brickwork of={parts.get('open') ?? NOTHING} />
            <Woods />
          </>
        )}
        deep={(
          <>
            <Darkness />
            <Brickwork of={parts.get('deep') ?? NOTHING} />
            <Brickwork of={crystals} look={CRYSTAL} />
            {CRYSTALS_SHINE.map(({ light, at }) => <Shine key={at.join()} light={light} position={at} />)}
            <LooseJewels />
            <Water at={[LAKE.x * STUD, heightOf(LAKE.floor) - 1.2 * PLATE, LAKE.z * STUD]} w={2 * (LAKE.rx + 3) * STUD} d={2 * (LAKE.rz + 3) * STUD} colour="#2f7f92" opacity={0.72} />
            <Beam />
            <Bats flying={FLIGHTS} asleep={asleep} />
          </>
        )}
      />
    </>
  );
}
