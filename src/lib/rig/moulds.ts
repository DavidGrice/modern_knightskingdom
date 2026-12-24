// What the original's figures hold and wear, each thing taken from one of them just as they have it: what is held goes
// through the ring of the fingers (the frame of a hand's grip, assemble.ts), what is worn is in the frame of the bone it
// is worn on, all at the original's size.
import * as THREE from 'three';
import { loadedOnce } from '../loadCache';
import { GOLD, PolishedMaterial, SILVER } from '../polish';
import { loadDonor } from './donors';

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

/** what one may be made of in place of its own: blued steel, or the original's two polished metals */
export type Steel = 'blued' | 'silver' | 'gold';

const BLUE = new THREE.Color('#6f7480');
/** its own colour, some of the way to blue */
function blued(material: THREE.Material): THREE.Material {
  const steel = material.clone() as THREE.MeshStandardMaterial;
  steel.color.lerp(BLUE, 0.375);
  return steel;
}

/** One of each, to make copies of: they share its shape and its materials. */
export const loadMould = loadedOnce(async ({ mould, steel }: { mould: Mould; steel?: Steel }): Promise<THREE.Mesh> => {
  const [figure, part] = MOULDS[mould];
  const thing = (await loadDonor(figure)).parts.get(part);
  if (!thing) throw new Error(`"${figure}" has no ${mould}`);
  if (!steel) return thing;
  const made = thing.clone();
  if (steel !== 'blued') made.material = new PolishedMaterial(steel === 'gold' ? GOLD : SILVER);
  else made.material = Array.isArray(thing.material) ? thing.material.map(blued) : blued(thing.material);
  return made;
}, ({ mould, steel = '' }) => `${mould}|${steel}`);

/** Loads them all ahead of the first who takes one in his hand. A failed load is reported by whoever wants the thing. */
export function preloadMoulds(): void {
  for (const mould of Object.keys(MOULDS) as Mould[]) loadMould({ mould }).catch(() => {});
}
