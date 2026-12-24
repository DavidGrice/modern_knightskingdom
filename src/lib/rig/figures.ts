// How each of the original's minifigures hangs together: where its bones turn, and which parts of its file are whose.
// Worked out from the original's own models by tools/model-parts.py, which says what the table holds.
import * as THREE from 'three';
import { BONES, HANGS_FROM, type RigBone } from './joints';

export interface BoneInFile {
  at: readonly number[];
  turn?: readonly number[];
  parts: readonly number[];
  grip?: readonly number[];
  holds?: readonly number[];
}
export type FigureInFile = Readonly<Partial<Record<RigBone, BoneInFile>>>;

/** A file's unit in metres. It is a millimetre of a real brick, eight of them to a stud, and a castle piece's stud is
 *  0.35 m: a man of five bricks, his head bare, stands 1.75 m tall. */
export const UNIT = 0.35 / 8;

export async function figureInFile(name: string): Promise<FigureInFile> {
  const figures = (await import('./figures.generated.json')).default as unknown as Record<string, FigureInFile>;
  if (!figures[name]) throw new Error(`"${name}" is not one of the original's minifigures`);
  return figures[name];
}

/** a file has its heights growing downwards, and its figures looking to where its third axis comes from */
const UPRIGHT = new THREE.Matrix4().makeScale(UNIT, -UNIT, -UNIT);
const STRAIGHT = [0, 0, 0, 1] as const;

/** What takes a point of a figure's file into the frame of one of its bones: metres, x to the figure's left, y up and z the
 *  way it looks while the bone lies straight, from the point the bone turns about (or from the point `about`). */
export function intoBone({ at, turn = STRAIGHT }: BoneInFile, about: readonly number[] = at): THREE.Matrix4 {
  const back = new THREE.Quaternion(-turn[0], -turn[1], -turn[2], turn[3]);
  return new THREE.Matrix4().makeRotationFromQuaternion(back).premultiply(UPRIGHT)
    .multiply(new THREE.Matrix4().makeTranslation(-about[0], -about[1], -about[2]));
}

export interface Joint {
  /** where the bone turns, in the frame of the one it hangs from (the hips': over the ground between the feet) */
  at: THREE.Vector3;
  /** in the frame of a hand, the middle of the ring its fingers make */
  grip?: THREE.Vector3;
}

/** a foot's joint is at the heel, so high over the sole (a file's units) */
const HEEL = 3.2;

/** The joints of a figure, in metres. (The Queen has no legs under her gown.) */
export function jointsOf(figure: FigureInFile): Partial<Record<RigBone, Joint>> {
  const { hips, leftfoot } = figure;
  if (!hips) throw new Error('a figure without hips');
  const soles = leftfoot ? leftfoot.at[1] + HEEL : 0; // (a rider's are up on the horse)
  const ground = { at: [hips.at[0], soles, hips.at[2]], parts: [] };
  const joints: Partial<Record<RigBone, Joint>> = {};
  for (const bone of BONES) {
    const own = figure[bone], parent = HANGS_FROM[bone];
    if (!own) continue;
    joints[bone] = { at: new THREE.Vector3(...own.at).applyMatrix4(intoBone(parent ? figure[parent]! : ground)) };
    if (own.grip) joints[bone].grip = new THREE.Vector3(...own.grip).applyMatrix4(intoBone(own));
  }
  return joints;
}
