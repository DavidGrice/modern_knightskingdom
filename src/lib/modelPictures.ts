// Which of the original game's pictures a material of a model wears. The original numbered them, and the game treats some
// in a way of its own: the studs on the bricks (lib/brickTops.ts), the flames (lib/flames.ts), whatever has a shape, a flag
// or a bush (lib/cardCutout.ts), the grass and the trees of the landscapes (lib/landscape.ts), and those that some faces wear
// by mistake (lib/faces.ts).
//
// In the models read as OBJ files a material has the number in its name: `tex001_s50t0` wears picture 1. The .glb files
// have lost the names, and hold each picture without one. There it is known by the checksum that a PNG carries of its
// own data, and the material is named as in the OBJ files (lib/modelLoader.ts).
import type { Material } from 'three';

/** the pictures that are to be known by sight, by the checksum of each */
const BY_CHECKSUM: ReadonlyMap<number, number> = new Map([
  [0xa6b4caef, 1], [0xd55a469c, 2], [0x43af8be5, 3], [0xaf7bf189, 4], [0xbc7e8531, 5],
  [0xbc1152ef, 9], [0xf1cb2ef9, 10], [0x2f1ae666, 80], [0xa3b6a0fe, 81], [0x7bcae66f, 85], [0x0eea5568, 91], [0x67ce3fa5, 161], [0x34f5f254, 264],
  // worn by faces at two of the challenge grounds
  [0xf2c4bda8, 13], [0xb4736a8c, 16], [0xf2ca5649, 23], [0xf6173855, 27],
  // of the landscapes
  [0x490eefbe, 171], [0x18eca5c9, 172], [0x35d5bad8, 173], [0x437eb89c, 174], [0xad7e2115, 175], [0x998477d2, 177],
  [0xc39cb2bb, 178], [0x52749db8, 179], [0x2d45e6f4, 180], [0x52e1827e, 181], [0x8e93edef, 183], [0xdd1c3c65, 184],
  [0xc0d08f58, 185], [0x723d638a, 186], [0xdbd03db6, 187], [0x2a47f644, 188], [0x5e6a922e, 189], [0x1a19845d, 190],
  [0xb8711b11, 191], [0x701a177c, 197], [0xcfa50ad3, 198], [0x20409e64, 199], [0x896e8954, 203],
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
