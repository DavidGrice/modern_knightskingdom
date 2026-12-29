// The brick figures, as everybody outside lib/rig/ sees them. In there: figures.ts (where the joints of the original's
// minifigures are), donors.ts (their files, taken apart at the joints), moulds.ts (what they hold and wear), assemble.ts (a
// figure of the game put together), clips.ts (the original's animations), MinifigAnimator.ts (what moves a figure),
// stances.ts (limbs that go their own way) and hitboxes.ts.
export type { RigJoint } from './rig/joints';
export { preloadClip } from './rig/clips';
export { assembleRiggedMinifig, lookKey, type RiggedMinifig } from './rig/assemble';
export { measureHitBoxes, measureHorse } from './rig/hitboxes';
