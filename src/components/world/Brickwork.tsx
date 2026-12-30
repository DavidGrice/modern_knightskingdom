'use client';
// Laid bricks (game/brickwork/lay.ts), however many thousand there are: a batch to each kind of brick, every copy in a colour
// of its own.
//
// A brick's file has a picture of its studs on its top. Round whoever looks, where one would see that it is flat, the studs
// are there in the round: one batch of them, filled again whenever the camera has gone a step.
import { Suspense, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { STUD, studsOn } from '@/game/brickwork/studs';
import type { Brick } from '@/game/data/builds';
import { urlOf } from '@/game/data/modelSizes';
import { groupBy } from '@/lib/groupBy';
import { memoFor } from '@/lib/memo';
import { PLASTIC } from '@/lib/plastic';
import { UNIT } from '@/lib/scale';
import { InstancedProp, type InstancedNode, type Look } from './InstancedProps';

/** the bricks by their files, those in a colour of their own apart from those as their file has them */
const batchesOf = memoFor((bricks: readonly Brick[]): { key: string; url: string; painted: boolean; nodes: InstancedNode[] }[] => (
  [...groupBy(bricks, ({ what, colour }) => `${what} ${!!colour}`)].map(([key, alike]) => ({
    key, url: urlOf(alike[0].what), painted: !!alike[0].colour,
    nodes: alike.map(({ at: [x, up, z], turn = 0, colour }): InstancedNode => (
      { x: x * 8 * UNIT, y: up * 3.2 * UNIT, z: z * 8 * UNIT, yaw: turn * Math.PI / 2, scale: 1, color: colour }
    )),
  }))
));

/** How far off studs still are in the round (metres), and to where they are as high as they are; how far the camera goes before
 *  they are looked for again, the side of the squares they are kept in, and how many there can be. */
const NEAR = 15, WHOLE = 7, STEP = 1.5, SQUARE = 4, MOST = 6000;
/** the studs of all of it, by the squares they are in, and how many of them there is to be room for */
const squaresOf = memoFor((bricks: readonly Brick[]) => {
  const studs = studsOn(bricks);
  return { squares: groupBy(studs, ({ x, z }) => `${Math.floor(x / SQUARE)} ${Math.floor(z / SQUARE)}`), many: Math.min(MOST, studs.length) };
});
const SHAPE = new THREE.CylinderGeometry(STUD.r, STUD.r, STUD.h, 12).translate(0, STUD.h / 2, 0);

/** Their plastic, in which they are the flatter the farther off they are, so that nobody sees them come or go. */
class StudMaterial extends THREE.MeshStandardMaterial {
  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
	transformed.y *= 1.0 - smoothstep( ${WHOLE.toFixed(1)}, ${(NEAR - STEP).toFixed(1)}, distance( ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz, cameraPosition ) );`);
  }
}
const PLAIN = new StudMaterial(PLASTIC);

const _eye = new THREE.Vector3(), _row = new THREE.Matrix4(), _tint = new THREE.Color();

function Studs({ of }: { of: readonly Brick[] }) {
  const mesh = useRef<THREE.InstancedMesh>(null), last = useRef<{ of: unknown; eye: THREE.Vector3 } | null>(null), { squares, many } = squaresOf(of);
  useFrame(({ camera }) => {
    const m = mesh.current;
    if (!m) return;
    m.parent!.worldToLocal(camera.getWorldPosition(_eye));
    if (last.current?.of === of && last.current.eye.distanceTo(_eye) < STEP) return;
    last.current = { of, eye: _eye.clone() };
    let n = 0;
    const [col, row] = [Math.floor(_eye.x / SQUARE), Math.floor(_eye.z / SQUARE)], out = Math.ceil(NEAR / SQUARE);
    for (let i = -out; i <= out; i++) {
      for (let k = -out; k <= out; k++) {
        for (const { x, y, z, colour } of squares.get(`${col + i} ${row + k}`) ?? []) {
          if (n === MOST || Math.hypot(x - _eye.x, y - _eye.y, z - _eye.z) > NEAR) continue;
          m.setMatrixAt(n, _row.makeTranslation(x, y, z));
          m.setColorAt(n++, _tint.set(colour));
        }
      }
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[SHAPE, PLAIN, many]} count={0} raycast={() => null} receiveShadow frustumCulled={false} dispose={null} />
  );
}

/** Works out what there is to know of bricks that will be drawn later on. With many thousand that takes long enough for the
 *  picture to stop, so what changes in the middle of a fight is made ready before it. */
export function makeReady(of: readonly Brick[]): void { batchesOf(of); squaresOf(of); }

/** `of`: keep its identity while nothing in it changes. `look`: what they are of, if not of plastic (and then they have no
 *  studs). `casts`: false for a room, see InstancedProps.tsx. */
export default function Brickwork({ of, look, casts }: { of: readonly Brick[]; look?: Look; casts?: boolean }) {
  return (
    <>
      {batchesOf(of).map(({ key, url, painted, nodes }) => (
        <Suspense key={key} fallback={null}><InstancedProp url={url} painted={painted} look={look} casts={casts} nodes={nodes} /></Suspense>
      ))}
      {!look && squaresOf(of).many > 0 && <Studs of={of} />}
    </>
  );
}
