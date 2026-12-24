// A figure of the game, put together from the original's: the head of one, the rest of another, in the colours of its look.
import * as THREE from 'three';
import type { FigureLook } from '@/game/types';
import { loadedOnce } from '../loadCache';
import { loadPalette, paletteColor } from '../minifig';
import { loadRest } from './clips';
import { loadDonor } from './donors';
import type { Joint } from './figures';
import { BONES, HANGS_FROM, type RigBone } from './joints';
import { MinifigAnimator } from './MinifigAnimator';

export interface RiggedMinifig {
  group: THREE.Group;
  joints: Record<RigBone, THREE.Group>;
  /** What is put in here is in the hand: the ring of its fingers goes round the middle of this, and the thing goes through
   *  it along y, its front to z. */
  grips: Record<Hand, THREE.Group>;
  animator: MinifigAnimator;
}
export type Hand = 'left' | 'right';
export const HANDS: readonly Hand[] = ['left', 'right'];

/** how tall a figure is by itself: five bricks. (The King's crown and the Bull's horns come on top.) */
export const FIGURE_HEIGHT = 1.75;

type Look = Omit<FigureLook, 'name'>;
const COLOURED: Partial<Record<RigBone, 'armColor' | 'handColor' | 'legColor' | 'hipColor'>> = {
  leftarm: 'armColor', rightarm: 'armColor', lefthand: 'handColor', righthand: 'handColor',
  leftleg: 'legColor', rightleg: 'legColor', leftfoot: 'legColor', rightfoot: 'legColor', hips: 'hipColor',
};

/** the names its parts are found by again in a copy */
const jointName = (bone: RigBone) => `joint_${bone}`;
const gripName = (hand: Hand) => `grip_${hand}`;

/** A figure with nothing drawn of it: its joints, each hung from the next, and its hands' grips. */
export function skeleton(own: Readonly<Partial<Record<RigBone, Joint>>>): Omit<RiggedMinifig, 'animator'> {
  const group = new THREE.Group(), joints = {} as RiggedMinifig['joints'], grips = {} as RiggedMinifig['grips'];
  const hang = (name: string, at: THREE.Vector3 | undefined, on: THREE.Group) => {
    const part = new THREE.Group();
    part.name = name;
    if (at) part.position.copy(at);
    on.add(part);
    return part;
  };
  for (const bone of BONES) {
    const parent = HANGS_FROM[bone];
    joints[bone] = hang(jointName(bone), own[bone]?.at, parent ? joints[parent] : group);
  }
  for (const hand of HANDS) grips[hand] = hang(gripName(hand), own[`${hand}hand`]?.grip, joints[`${hand}hand`]);
  return { group, joints, grips };
}

/** One of each look, which nobody plays with: those that are seen are copies of it, and share its shapes and materials. */
const pattern = loadedOnce(async (look: Look): Promise<THREE.Group> => {
  const [head, body, colours] = await Promise.all([loadDonor(look.headDonor), loadDonor(look.bodyDonor), loadPalette()]);
  const { group, joints } = skeleton(body.bones);
  for (const bone of BONES) {
    const coloured = COLOURED[bone], number = coloured && look[coloured];
    const colour = number === undefined ? null : paletteColor(colours, number);
    /** what is printed on keeps its picture's colours */
    const dyed = (material: THREE.Material): THREE.Material => {
      if (!colour || (material as THREE.MeshStandardMaterial).map) return material;
      const own = material.clone() as THREE.MeshStandardMaterial;
      own.color.copy(colour);
      return own;
    };
    for (const mesh of (bone === 'head' ? head : body).bones[bone]?.meshes ?? []) {
      const own = mesh.clone();
      own.material = Array.isArray(mesh.material) ? mesh.material.map(dyed) : dyed(mesh.material);
      joints[bone].add(own);
    }
  }
  return group;
}, (look) => [look.headDonor, look.bodyDonor, look.armColor, look.handColor, look.legColor, look.hipColor].join('|'));

/** A figure of this look, `height` metres tall without what it wears on its head. All that is hung on it is as large as it
 *  is on a figure of FIGURE_HEIGHT, and grows and shrinks along with it. */
export async function assembleRiggedMinifig(look: Look, height = FIGURE_HEIGHT): Promise<RiggedMinifig> {
  const [first, rest] = await Promise.all([pattern(look), loadRest()]);
  const group = first.clone(true);
  group.scale.setScalar(height / FIGURE_HEIGHT);
  const named = (name: string) => group.getObjectByName(name) as THREE.Group;
  const joints = Object.fromEntries(BONES.map((bone) => [bone, named(jointName(bone))])) as Record<RigBone, THREE.Group>;
  const grips = Object.fromEntries(HANDS.map((hand) => [hand, named(gripName(hand))])) as Record<Hand, THREE.Group>;
  return { group, joints, grips, animator: new MinifigAnimator(joints, rest) };
}
