// The bones of a minifigure, named as the original's animations name them, and which each of them hangs from.

/** the seven that a blow tells apart, and that a figure falls apart into: a hand counts to its arm, a foot to its leg */
export type RigJoint = 'head' | 'body' | 'hips' | 'leftarm' | 'rightarm' | 'leftleg' | 'rightleg';
export const JOINTS: readonly RigJoint[] = ['head', 'body', 'hips', 'leftarm', 'rightarm', 'leftleg', 'rightleg'];

export type RigBone = RigJoint | 'lefthand' | 'righthand' | 'leftfoot' | 'rightfoot';

/** what each hangs from; each comes after what it hangs from */
export const HANGS_FROM: Readonly<Record<RigBone, RigBone | null>> = {
  hips: null, body: 'hips', head: 'body',
  leftarm: 'body', rightarm: 'body', lefthand: 'leftarm', righthand: 'rightarm',
  leftleg: 'hips', rightleg: 'hips', leftfoot: 'leftleg', rightfoot: 'rightleg',
};
export const BONES = Object.keys(HANGS_FROM) as readonly RigBone[];
