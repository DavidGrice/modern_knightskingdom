// Which of the original game's pictures a material of a model wears. The original numbered them, and the game treats some
// in a way of its own: the studs on the bricks (lib/brickTops.ts), the flames (lib/flames.ts).
//
// In the models read as OBJ files a material has the number in its name: `tex001_s50t0` wears picture 1. The .glb files
// have lost the names, and hold each picture without one. There it is known by the checksum that a PNG carries of its
// own data, and the material is named as in the OBJ files (lib/modelPrints.ts).
import type { Material } from 'three';

/** the pictures that are to be known by sight, by the checksum of each */
const BY_CHECKSUM: ReadonlyMap<number, number> = new Map([
  [0xa6b4caef, 1], [0xd55a469c, 2], [0x43af8be5, 3], [0xaf7bf189, 4], [0xbc7e8531, 5],
  [0xf1cb2ef9, 10],
]);

/** the number of the picture `material` wears, or null if its name does not say */
export function pictureOn(material: Material): number | null {
  const number = /^tex(\d+)/.exec(material.name)?.[1];
  return number === undefined ? null : Number(number);
}

/** what a material that wears picture `number` is called */
export const pictureName = (number: number): string => `tex${String(number).padStart(3, '0')}`;

/** the number of the picture in `png`, a PNG file, if it is one of those to be known by sight */
export function pictureIn(png: ArrayBuffer): number | undefined {
  // a PNG ends with its data's checksum (four bytes) and a closing part of twelve
  return png.byteLength < 16 ? undefined : BY_CHECKSUM.get(new DataView(png).getUint32(png.byteLength - 16));
}
