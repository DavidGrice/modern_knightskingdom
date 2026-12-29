// What the original's figures hold and wear, each thing taken from one of them just as they have it: what is held goes
// through the ring of the fingers (the frame of a hand's grip, assemble.ts), what is worn is in the frame of the bone it
// is worn on, all at the original's size.
import * as THREE from 'three';
import { loadedOnce } from '../loadCache';
import { UNIT } from '../scale';
import { loadDonor } from './donors';
import { gripOn, metalOn, type Grip, type Metal } from './finishes';

/** whose each is, and the number of the part in that figure's file */
export const MOULDS = {
  sword: ['minifigrichardstrong03', 33],
  greatsword: ['minifigkingleo01', 37], // the King's own, and Cedric's
  axe: ['minifiggilbertbad01', 31],
  halberd: ['minifiggenericgood00', 34],
  spear: ['minifigrichardstrong02', 32],
  lance: ['minifigrichardstrong01', 34],
  crossbow: ['minifiggilbertbad03', 33],
  bolt: ['minifiggilbertbad03', 31],
  bow: ['minifigjohnmayne01', 39],
  arrow: ['minifigjohnmayne01', 38],
  lionshield: ['minifigkingleo01', 44],
  bullshield: ['minifigcedricbull01', 44],
  helmet: ['minifiggenericgood00', 25],
  hood: ['minifiggenericgood00', 27], // (with the face that looks out of it)
} as const satisfies Record<string, readonly [figure: string, part: number]>;

export type Mould = keyof typeof MOULDS;

/** what a corner of a thing belongs to: its metal, its grip, or neither, and that stays as it is */
type Piece = 'metal' | 'grip' | 'own';
/** which piece a triangle is of, by the least and the greatest of its corners (in the original's units, a stud is 8) */
type Pieces = (low: THREE.Vector3, high: THREE.Vector3) => Piece;

/** a sword or a polearm: what goes through the hand is its grip or its shaft, from `from` up to `to`; all else is metal */
const heldAt = (from: number, to: number): Pieces => (low, high) => (low.y < to && high.y > from ? 'grip' : 'metal');

/** of what one can make in several metals, which part is of the metal, and which the hand has hold of */
const PIECES: Partial<Record<Mould, Pieces>> = {
  sword: heldAt(-6, 2),
  greatsword: heldAt(-3.5, 2),
  halberd: heldAt(-17, 32),
  spear: heldAt(-14, 24.5),
  // the stock and the handle beneath it; the arms of the bow and the stirrup are metal, the string is a string
  crossbow: (low, high) => {
    if (low.x > -1.7 && high.x < 1.7 && (low.z < 12 || high.y > 6.6)) return 'grip';
    return high.z < 6.7 && low.y > 4.9 && high.y < 6.8 ? 'own' : 'metal';
  },
  // it is all of wood, shod with metal at both its ends
  bow: (low, high) => (Math.max(-low.z, high.z) < 0.1 ? 'own' : low.y > 24 || high.y < -16 ? 'metal' : 'grip'),
  arrow: (low) => (low.x > 7.9 ? 'metal' : 'own'),
  bolt: (low) => (low.z > 4.8 ? 'metal' : 'own'),
};

/** `thing` made of other stuff: it shares its shape, and has its triangles in the order of what they are made of */
function madeOf(thing: THREE.Mesh, pieces: Pieces, metal: Metal, grip: Grip): THREE.Mesh {
  const { geometry } = thing, { index } = geometry, corners = geometry.getAttribute('position');
  const count = index ? index.count : corners.count, own = [thing.material].flat();
  const groups = geometry.groups.length ? geometry.groups : [{ start: 0, count, materialIndex: 0 }];
  const triangles = new Map<THREE.Material, number[]>();
  const low = new THREE.Vector3(), high = new THREE.Vector3(), corner = new THREE.Vector3();
  for (const { start, count: many, materialIndex = 0 } of groups) {
    for (let i = start; i < start + many; i += 3) {
      const three = [i, i + 1, i + 2].map((n) => (index ? index.getX(n) : n));
      low.setScalar(Infinity);
      high.setScalar(-Infinity);
      for (const n of three) {
        corner.fromBufferAttribute(corners, n).divideScalar(UNIT);
        low.min(corner);
        high.max(corner);
      }
      const was = own[materialIndex], piece = pieces(low, high);
      const is = piece === 'metal' ? metalOn(was, metal, grip) : piece === 'grip' ? gripOn(was, metal, grip) : was;
      if (!triangles.has(is)) triangles.set(is, []);
      triangles.get(is)!.push(...three);
    }
  }
  const made = thing.clone(), shape = made.geometry = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) shape.setAttribute(name, attribute);
  shape.setIndex([...triangles.values()].flat());
  made.material = [...triangles.keys()];
  let start = 0;
  [...triangles.values()].forEach(({ length }, i) => { shape.addGroup(start, length, i); start += length; });
  return made;
}

/** a thing, and what it is made of where that is not what the original's is of */
export interface Made { mould: Mould; metal?: Metal; grip?: Grip }

/** One of each, to make copies of: they share its shape and its materials. */
export const loadMould = loadedOnce(async ({ mould, metal, grip = 'plain' }: Made): Promise<THREE.Mesh> => {
  const [figure, part] = MOULDS[mould], pieces = PIECES[mould];
  const thing = (await loadDonor(figure)).parts.get(part);
  if (!thing) throw new Error(`"${figure}" has no ${mould}`);
  return pieces && metal ? madeOf(thing, pieces, metal, grip) : thing;
}, ({ mould, metal = '', grip = 'plain' }) => (metal ? `${mould}|${metal}|${grip}` : mould));

/** Loads them all ahead of the first who takes one in his hand. A failed load is reported by whoever wants the thing. */
export function preloadMoulds(): void {
  for (const mould of Object.keys(MOULDS) as Mould[]) loadMould({ mould }).catch(() => {});
}
