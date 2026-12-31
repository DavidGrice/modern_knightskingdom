'use client';
// A wild place (game/wilds/): its ground, which is the open country's and what the place has made of it, the water on that, its ways, its
// trees, the giants' bricks, and all that people have laid there. (What is set down among it is with whatever else stands about in a
// world: game/scenery.ts.)
//
// Each of them is there from the beginning as one sees it from afar, and the rest comes as somebody comes near (components/realm/Lands.tsx).
import { Suspense, useEffect, useMemo, type ComponentType, type Ref } from 'react';
import * as THREE from 'three';
import { studsOn, STUD } from '@/game/brickwork/studs';
import { urlOf } from '@/game/data/modelSizes';
import { ROAD_HALF } from '@/game/realm/country';
import { roadOf } from '@/game/realm/mesh';
import type { RealmPlace } from '@/game/realm/plan';
import { wildPlace } from '@/game/wilds';
import { bricksOf, giantsOf, landmarksOf, treesOf } from '@/game/wilds/laid';
import { wildGround, wildWater, wildY } from '@/game/wilds/land';
import type { Giant } from '@/game/wilds/types';
import { groupBy } from '@/lib/groupBy';
import { PLASTIC } from '@/lib/plastic';
import { EARTH, geometryOf } from '../realm/Country';
import Brickwork from '../world/Brickwork';
import { COUNTRY } from '../world/grass';
import { InstancedProp } from '../world/InstancedProps';
import { useRippleTexture } from '../world/useRippleTexture';
import { useWorldFrame } from '../world/useWorldFrame';
import ArchersMarks from './ArchersMarks';
import HarborLights from './HarborLights';
import IsleFire from './IsleFire';
import MoorLights from './MoorLights';
import SolvedTables from './SolvedTables';
import Strand from './Strand';
import Water from './Water';

/** what else there is in one of them that no other has */
const BESIDES: Partial<Record<RealmPlace, ComponentType>> = { 'builders-field': SolvedTables, 'barrow-moor': MoorLights, 'hollow-wood': ArchersMarks, 'amber-coast': Strand, 'lantern-harbor': HarborLights, 'ember-isle': IsleFire };

function Ground({ place, to }: { place: RealmPlace; to?: Ref<THREE.Group> }) {
  const ground = useMemo(() => geometryOf(wildGround(place)), [place]);
  useEffect(() => () => ground.dispose(), [ground]);
  return <group name="ground" ref={to}><mesh geometry={ground} material={COUNTRY} receiveShadow castShadow /></group>;
}

/** (as the country's: components/realm/Country.tsx) */
function Sea({ place }: { place: RealmPlace }) {
  const water = useMemo(() => { const drawn = wildWater(place); return drawn && geometryOf(drawn); }, [place]);
  useEffect(() => () => water?.dispose(), [water]);
  return water && <Waves of={water} />;
}
function Waves({ of }: { of: THREE.BufferGeometry }) {
  const ripple = useRippleTexture();
  useWorldFrame((_, dt) => {
    ripple.offset.x += dt * 0.012;
    ripple.offset.y += dt * 0.005;
  });
  return <mesh geometry={of} receiveShadow><meshStandardMaterial map={ripple} color="#5fb3c8" roughness={0.35} metalness={0.1} transparent opacity={0.86} /></mesh>;
}

function Ways({ place }: { place: RealmPlace }) {
  const ways = useMemo(() => wildPlace(place)!.ways.map((line) => geometryOf(roadOf(line, ROAD_HALF * 0.8, (x, z) => wildY(place, x, z)))), [place]);
  useEffect(() => () => ways.forEach((way) => way.dispose()), [ways]);
  return ways.map((way, i) => <mesh key={i} name="a way" geometry={way} material={EARTH} receiveShadow />);
}

const TREES = [['tall', '/assets/props/scenery/l347100.glb'], ['low', '/assets/props/scenery/l243500.glb']] as const;
function Trees({ place }: { place: RealmPlace }) {
  const trees = treesOf(place);
  return <Suspense fallback={null}>{TREES.map(([kind, url]) => trees[kind].length > 0 && <InstancedProp key={kind} url={url} nodes={trees[kind]} />)}</Suspense>;
}

/** (a stud of a giant's brick is as large as a barrel, and one sees it from anywhere) */
const STUDS = new THREE.CylinderGeometry(STUD.r, STUD.r, STUD.h, 20).translate(0, STUD.h / 2, 0), SMOOTH = new THREE.MeshStandardMaterial(PLASTIC);
function Giants({ of }: { of: readonly Giant[] }) {
  const files = useMemo(() => [...groupBy(of, ({ what }) => what)].map(([what, those]) => ({ url: urlOf(what), nodes: those.map(({ colour, ...at }) => ({ ...at, color: colour })) })), [of]);
  const studs = useMemo(() => {
    const spot = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(), all: { at: THREE.Matrix4; colour: string }[] = [];
    for (const { what, x, y, z, yaw, scale, colour, worn, leaves } of of) {
      turn.setFromAxisAngle(up, yaw);
      for (const stud of worn || leaves ? [] : studsOn([{ what, at: [0, 0, 0], colour }])) {
        spot.set(stud.x, stud.y, stud.z).multiplyScalar(scale).applyQuaternion(turn);
        all.push({ at: new THREE.Matrix4().compose(spot.set(spot.x + x, spot.y + y, spot.z + z), turn, size.setScalar(scale)), colour });
      }
    }
    const mesh = new THREE.InstancedMesh(STUDS, SMOOTH, all.length), hue = new THREE.Color();
    all.forEach(({ at, colour }, i) => { mesh.setMatrixAt(i, at); mesh.setColorAt(i, hue.set(colour)); });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  }, [of]);
  useEffect(() => () => { studs.dispose(); }, [studs]);
  return (
    <group name="the giants' bricks">
      {files.map(({ url, nodes }) => <Suspense key={url} fallback={null}><InstancedProp url={url} painted nodes={nodes} /></Suspense>)}
      <primitive object={studs} />
    </group>
  );
}

/** all that people have laid there, and what is on that */
function Laid({ place }: { place: RealmPlace }) {
  const { pools = [] } = wildPlace(place)!, Besides = BESIDES[place];
  return (
    <>
      <Brickwork of={bricksOf(place)} />
      {pools.map(({ x, y, z, ...pool }) => <Water key={`${x} ${z}`} at={[x, y, z]} {...pool} />)}
      {Besides && <Besides />}
    </>
  );
}

/** `ground`: is given what holds the ground there (world/useGround.ts). `isWhole`: somebody is near, and sees more than what is always
 *  there: the land, its water and its trees, and whatever is large enough to be seen from the next hill. */
export default function WildPlace({ place, ground, isWhole = true }: { place: RealmPlace; ground?: Ref<THREE.Group>; isWhole?: boolean }) {
  const giants = giantsOf(place), landmarks = landmarksOf(place);
  return (
    <>
      <Ground place={place} to={ground} />
      <Sea place={place} />
      <Ways place={place} />
      <Trees place={place} />
      {giants.length > 0 && <Giants of={giants} />}
      {isWhole ? <Laid place={place} /> : landmarks.length > 0 && <Brickwork of={landmarks} />}
    </>
  );
}
