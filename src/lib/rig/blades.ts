// Where the blade of a weapon is, or the head of a bolt or an arrow, for those that have an element in it (quenched.ts): the part of
// the mould that is blade, the air round it, and what flies off it. (The air round somebody who has been struck with one is made
// here too.)
import * as THREE from 'three';
import { loadedOnce } from '../loadCache';
import { memoEach } from '../memo';
import { mulberry32 } from '../rng';
import { UNIT } from '../scale';
import { loadMould, type Mould } from './moulds';

/** how much room something has, in the original's units (a stud is 8): it reaches from `from` up to `to`, `wide` to both sides (in z)
 *  and `thick` to the front and the back of its middle, which is `off` to the side */
interface Room { from: number; to: number; wide: number; thick: number; off?: number }
/** ...and which triangles of the weapon are blade, by the least and the greatest of their corners */
interface Blade extends Room {
  is: (low: THREE.Vector3, high: THREE.Vector3) => boolean;
  /** Of what does not stand upright in its mould: where its middle is, which way it points and to which side it is wide. All the
   *  rest is said as if it stood there. */
  lies?: { at: readonly [x: number, y: number, z: number]; up: readonly [x: number, y: number, z: number]; wide: readonly [x: number, y: number, z: number] };
}

export const BLADES: Partial<Record<Mould, Blade>> = {
  sword: { from: 5, to: 26, wide: 2.4, thick: 0.8, is: (_, high) => high.y > 20 },
  greatsword: { from: 6, to: 36, wide: 2.4, thick: 0.8, is: (_, high) => high.y > 20 },
  // the axe, the hook on its back and the point: all but the block that they sit in. (What shines most is the axe.)
  halberd: { from: 34, to: 53, wide: 5.6, thick: 0.6, off: 7, is: (low, high) => high.z > 5.5 || low.z < -2.5 || high.y > 47 },
  spear: { from: 26, to: 44, wide: 2.6, thick: 0.8, is: (_, high) => high.y > 27 },
  // (the metal at the end of each: moulds.ts)
  bolt: { from: -1.6, to: 1.6, wide: 1, thick: 0.5, is: (low) => low.z > 4.8, lies: { at: [0, 8.3, 6.4], up: [0, 0, 1], wide: [1, 0, 0] } },
  arrow: { from: -2, to: 2, wide: 1.6, thick: 0.5, is: (low) => low.x > 7.9, lies: { at: [10, 4, 0], up: [1, 0, 0], wide: [0, 1, 0] } },
};

/** how far round it there is anything to see, in the same units */
export const AIR = 7;

/** The blade alone, sharing the corners of the weapon that it is part of. */
const loadFace = loadedOnce(async (mould: Mould): Promise<THREE.BufferGeometry> => {
  const { geometry } = await loadMould({ mould }), { index } = geometry, corners = geometry.getAttribute('position'), { is } = BLADES[mould]!;
  const low = new THREE.Vector3(), high = new THREE.Vector3(), corner = new THREE.Vector3(), face = new THREE.BufferGeometry(), of: number[] = [];
  for (let i = 0; i < (index ?? corners).count; i += 3) {
    const three = [i, i + 1, i + 2].map((n) => (index ? index.getX(n) : n));
    low.setScalar(Infinity);
    high.setScalar(-Infinity);
    for (const n of three) {
      corner.fromBufferAttribute(corners, n).divideScalar(UNIT);
      low.min(corner);
      high.max(corner);
    }
    if (is(low, high)) of.push(...three);
  }
  for (const name of ['position', 'normal']) face.setAttribute(name, geometry.getAttribute(name));
  return face.setIndex(of);
});

/* The air and the motes are flat pieces that turn to whoever looks, each in its shader (quenched.ts). To anybody who draws them with
   another one, as the line round a marked foe does (components/world/markOverlay.ts), they are nothing: all the corners of a piece
   are at one place, or on one line, and `corner` says which of them each is. */

const CORNERS = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
const reaches = (shape: THREE.BufferGeometry, { from, to, off = 0 }: Room, by: number) => {
  shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (from + to) / 2, off).multiplyScalar(UNIT), ((to - from) / 2 + by) * UNIT);
  return shape;
};

/** One piece up the middle of it. (`room`: from where to where it is, and half its width and thickness.) */
function airRound(room: Room): THREE.BufferGeometry {
  const { from, to, wide, thick, off = 0 } = room, shape = new THREE.BufferGeometry();
  const at = [0, 1, 2, 3, 4, 5].flatMap((i) => [0, (CORNERS[2 * i + 1] < 0 ? from - AIR : to + AIR) * UNIT, off * UNIT]);
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  shape.setAttribute('corner', new THREE.Float32BufferAttribute(CORNERS, 2));
  shape.setAttribute('room', new THREE.Float32BufferAttribute(Array.from({ length: 6 }, () => [from, to, wide, thick]).flat(), 4));
  return reaches(shape, room, 2 * AIR);
}

/** So many motes: where on it each begins, and a number of its own (`luck`), by which the shader has no two of them do the same. */
const MOTES = 18;
function motesRound(room: Room): THREE.BufferGeometry {
  const { from, to, wide, thick, off = 0 } = room, shape = new THREE.BufferGeometry(), luck = mulberry32(7);
  const each = Array.from({ length: MOTES }, (_, i) => ({ up: (i + 0.5) / MOTES, side: 2 * luck() - 1, front: i % 2 ? 1 : -1, luck: luck() }));
  shape.setAttribute('position', new THREE.Float32BufferAttribute(each.flatMap(({ up, side, front }) => (
    Array.from({ length: 6 }, () => [thick * front * UNIT, (from + (to - from) * up) * UNIT, (off + wide * side) * UNIT]).flat())), 3));
  shape.setAttribute('corner', new THREE.Float32BufferAttribute(each.flatMap(() => CORNERS), 2));
  shape.setAttribute('luck', new THREE.Float32BufferAttribute(each.flatMap((mote) => Array<number>(6).fill(mote.luck)), 1));
  return reaches(shape, room, 20);
}

/** the air and the motes round something, to be drawn with an element's (temperOf) */
export const roundIt = (room: Room) => ({ air: airRound(room), motes: motesRound(room) });
const roundBlade = memoEach((mould: Mould) => roundIt(BLADES[mould]!));

/** what there is to draw of a blade with an element in it, in the frame of its mould */
export type Drawn = Record<'face' | 'air' | 'motes', THREE.BufferGeometry>;
export const loadBlade = async (mould: Mould): Promise<Drawn> => ({ face: await loadFace(mould), ...roundBlade(mould) });

/** its middle, where its light comes from (metres), in the frame that its air and its motes are in */
export function middleOf(mould: Mould): [x: number, y: number, z: number] {
  const { from, to, off = 0 } = BLADES[mould]!;
  return [0, ((from + to) / 2) * UNIT, off * UNIT];
}

/** Where that frame is in the mould's own: nowhere else, for a blade that stands upright there. */
export const frameOf = memoEach((mould: Mould): { position?: THREE.Vector3; quaternion?: THREE.Quaternion } => {
  const { lies } = BLADES[mould]!;
  if (!lies) return {};
  const [at, up, wide] = [lies.at, lies.up, lies.wide].map((way) => new THREE.Vector3(...way));
  const turned = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, wide), up, wide);
  return { position: at.multiplyScalar(UNIT), quaternion: new THREE.Quaternion().setFromRotationMatrix(turned) };
});
