// A figure of the game, put together from the original's: the head of one, the rest of another, in the colours of its look.
import * as THREE from 'three';
import type { FigureLook } from '@/game/types';
import { loadedOnce } from '../loadCache';
import { materialsOf } from '../meshesOf';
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

type Look = Omit<FigureLook, 'name'>;
/** what a figure is put together from (TypeScript asks for whatever a look may have) */
const PUT_TOGETHER_FROM = Object.keys({
  headDonor: 1, bodyDonor: 1, armColor: 1, handColor: 1, legColor: 1, hipColor: 1, shirtColor: 1, headgearColor: 1, bareHead: 1,
} satisfies Record<keyof Look, 1>) as (keyof Look)[];
/** What tells one look from another, for whoever keeps something by it: a figure, a picture. A name is no part of it. */
export const lookKey = (look: Look): string => PUT_TOGETHER_FROM.map((part) => look[part]).join('|');

const COLOURED: Partial<Record<RigBone, 'armColor' | 'handColor' | 'legColor' | 'hipColor' | 'shirtColor' | 'headgearColor'>> = {
  head: 'headgearColor', body: 'shirtColor',
  leftarm: 'armColor', rightarm: 'armColor', lefthand: 'handColor', righthand: 'handColor',
  leftleg: 'legColor', rightleg: 'legColor', leftfoot: 'legColor', rightfoot: 'legColor', hips: 'hipColor',
};

/** the original's people's: a head is of one piece with its hat, and is told from it by this */
const SKIN = /^glit018/;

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
  const { group, joints } = skeleton(body.bones), plain = look.shirtColor !== undefined;
  const printed = (material: THREE.Material) => !!(material as THREE.MeshStandardMaterial).map;
  for (const bone of BONES) {
    const coloured = COLOURED[bone], number = coloured && look[coloured];
    const colour = number === undefined ? null : paletteColor(colours, number);
    /** a face stays as it is, and what is printed on a dress that is not plain keeps its picture's colours */
    const stays = (material: THREE.Material) => (bone === 'head' ? printed(material) || SKIN.test(material.name) : printed(material) && !plain);
    const dyed = (material: THREE.Material): THREE.Material => {
      if (!colour || stays(material)) return material;
      const own = material.clone() as THREE.MeshStandardMaterial;
      own.map = null;
      own.color.copy(colour);
      return own;
    };
    for (const mesh of (bone === 'head' ? head : body).bones[bone]?.meshes ?? []) {
      // (the part of a head that has the face stays on)
      if (bone === 'head' && look.bareHead && !materialsOf(mesh).some(printed)) continue;
      const own = mesh.clone();
      own.material = Array.isArray(mesh.material) ? mesh.material.map(dyed) : dyed(mesh.material);
      joints[bone].add(own);
    }
  }
  return group;
}, lookKey);

/** A figure of this look. All of them are as tall as one another, 1.75 m: the King's crown and the Bull's horns come on top. */
export async function assembleRiggedMinifig(look: Look): Promise<RiggedMinifig> {
  const [first, rest] = await Promise.all([pattern(look), loadRest()]);
  const group = first.clone(true);
  const named = (name: string) => group.getObjectByName(name) as THREE.Group;
  const joints = Object.fromEntries(BONES.map((bone) => [bone, named(jointName(bone))])) as Record<RigBone, THREE.Group>;
  const grips = Object.fromEntries(HANDS.map((hand) => [hand, named(gripName(hand))])) as Record<Hand, THREE.Group>;
  return { group, joints, grips, animator: new MinifigAnimator(joints, rest) };
}
