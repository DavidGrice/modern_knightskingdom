// Where the jewels of a weapon are: the original's own cut stone, a stud wide, made smaller and let into the metal as far as its
// edge, or a little further where that is round. One sees a weapon from both its sides, so a seat holds a stone on each of them.
// (seats.test.ts holds that no stone stands off the thing, is lost in it, or comes out on its other side.)
import * as THREE from 'three';
import { SetJewelMaterial } from '../crystal';
import { loadedOnce } from '../loadCache';
import { memoEach } from '../memo';
import { meshesOf } from '../meshesOf';
import { ModelLoader } from '../modelLoader';
import { UNIT } from '../scale';
import type { Mould } from './moulds';

/** a stone: the middle of its edge, in the original's units (a stud is 8), which way it looks, and how wide it is */
interface Stone { at: readonly [x: number, y: number, z: number]; out: readonly [x: number, y: number, z: number]; wide: number }

type Axis = 0 | 1 | 2;
/** one at `at`, and another on the far side: `across` is the way through the thing from face to face */
const through = (across: Axis, at: Stone['at'], wide: number): Stone[] => [1, -1].map((side): Stone => {
  const there = at.map((n, i) => (i === across ? n * side : n)), out = [0, 1, 2].map((i) => (i === across ? side : 0));
  return { at: there as unknown as Stone['at'], out: out as unknown as Stone['out'], wide };
});

/** Of what one can set jewels into: the seats, in the order in which they are filled. */
export const SEATS: Partial<Record<Mould, readonly (readonly Stone[])[]>> = {
  sword: [through(0, [1.4, 4, 0], 2.2)],
  // in the middle of the guard, in the pommel, and in the balls at the ends of the guard
  greatsword: [
    through(0, [1.5, 4.25, 0], 2.4),
    through(0, [1.6, -6.4, 0], 2.9),
    [-5.65, 5.65].flatMap((z) => through(0, [1.47, 4.8, z], 1.7)),
  ],
  // in the block on which its axe sits, in the axe, and at the foot of its point
  halberd: [through(0, [1.6, 42.4, 0], 3.2), through(0, [0.75, 42.4, 7.6], 2.9), through(0, [0.85, 50.2, 0], 2.1)],
  // where its point is widest, further up, and in the shaft below
  spear: [through(0, [0.8, 30, 0], 3.2), through(0, [0.8, 34.6, 0], 2.2), through(0, [1.5, 23, 0], 1.7)],
  // before the bolt, in both sides of the stock, and on the arms of the bow
  crossbow: [
    [{ at: [0, 7.5, 11.6], out: [0, 1, 0], wide: 2.7 }],
    through(0, [1.6, 5.6, -5], 2.7),
    [-4.2, 4.2].map((x): Stone => ({ at: [x, 6.88, 9.95], out: [0, 1, 0], wide: 1.4 })),
  ],
  // over the hand, and then on both of its limbs, near and far
  bow: [
    through(2, [-0.05, 8.4, 1.5], 2.2),
    [15.4, -7.4].flatMap((y) => through(2, [-0.55, y, 1.32], 1.8)),
    [21.4, -13.4].flatMap((y) => through(2, [-1.9, y, 1.08], 1.5)),
  ],
};

/** where the first `many` of them are in a weapon, with so much of it round them (in the original's units) as to see what they are in */
const ROUND = 4;
export const roundSeats = (mould: Mould, many: number): THREE.Box3 => new THREE.Box3()
  .setFromPoints((SEATS[mould] ?? []).slice(0, many).flat().map(({ at }) => new THREE.Vector3(...at).multiplyScalar(UNIT))).expandByScalar(ROUND * UNIT);

/** The original's loose stone as its file has it: it lies along y, with its point at -8.8, its edge, where it is widest, at -7.4,
 *  and the thin end that goes into a brick at 0. */
export const STONE = { url: '/assets/props/castle_accessories/00_l3015300.glb', wide: 8, edge: -7.4, looks: new THREE.Vector3(0, -1, 0) };
/** It stands out so many times as far as the original's, for a weapon is seen from farther off than a loose stone; and what is
 *  let into the metal is so flat that it does not come out on the other side. */
const OUT = 1.25, IN = 0.1;

/** how large a stone is beside its seat, by how it is cut */
export const FILLS = { flawed: 0.8, clear: 0.9, perfect: 1 } as const;

/** its corners, for a stone as wide as 1, from the middle of its edge */
const loadStone = loadedOnce(async (url) => {
  const [{ geometry }] = meshesOf((await new ModelLoader().loadAsync(url)).scene), corners = (geometry.index ? geometry.toNonIndexed() : geometry).getAttribute('position');
  return Array.from({ length: corners.count }, (_, i) => {
    const corner = new THREE.Vector3().fromBufferAttribute(corners, i), deep = corner.y - STONE.edge;
    return corner.set(corner.x - STONE.wide / 2, deep * (deep < 0 ? OUT : IN), corner.z - STONE.wide / 2).divideScalar(STONE.wide);
  });
});

/** what there is of a jewel in a weapon: in which of its seats, how it is cut, and its colour */
export interface Jewel { mould: Mould; seat: number; cut: keyof typeof FILLS; colour: string }

const shapeOf = loadedOnce(async ({ mould, seat, cut }: Omit<Jewel, 'colour'>) => {
  const corners = await loadStone(STONE.url), turned = new THREE.Quaternion(), middle = new THREE.Vector3(), out = new THREE.Vector3();
  return new THREE.BufferGeometry().setFromPoints((SEATS[mould]?.[seat] ?? []).flatMap(({ at, out: way, wide }) => {
    turned.setFromUnitVectors(STONE.looks, out.set(...way));
    middle.set(...at);
    return corners.map((corner) => corner.clone().multiplyScalar(wide * FILLS[cut]).applyQuaternion(turned).add(middle).multiplyScalar(UNIT));
  }));
}, ({ mould, seat, cut }) => [mould, seat, cut].join(' '));

/** (of each colour one for everybody) */
const materialOf = memoEach((colour: string) => new SetJewelMaterial({ color: colour, emissiveIntensity: 0.4 }));

/** The stones of one jewel in a weapon, in the frame of its mould (moulds.ts). They share their shape and their material. */
export async function loadSet({ colour, ...where }: Jewel): Promise<THREE.Mesh> {
  const set = new THREE.Mesh(await shapeOf(where), materialOf(colour));
  set.castShadow = true;
  return set;
}
