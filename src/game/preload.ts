'use client';
// Upfront cache-warming (2026-07-20): the first time a given building GLB or
// enemy minifig donor was actually needed mid-play, its parse cost was paid
// right then — a visible hitch right as a just-finished building's model
// should pop in, or the moment the session's first skeleton (or the rare
// dragon) rises. Warming every commonly-spawned model's cache once, right
// after the game screen mounts, moves that cost off those exact moments.
import { BUILDABLES } from './data/buildables';
import { loadDonor } from '@/lib/rig/donors';
import { preloadMoulds } from '@/lib/rig/moulds';
import { loadDragonRig } from '@/components/world/DragonOmen';
import { CAPTAINS } from './data/captains';
import { KIND_FIGURE } from './data/enemies';
import { preloadModel } from './models';
import { modelsOf } from './pieces';

// every enemy kind's minifig donor (game/data/enemies.ts's KIND_FIGURE, the
// figures EnemyFigure.tsx draws — taken from there, so a new kind is warmed
// too), and those of the outlaw bands' captains — these are OBJ+MTL, not GLTF, so they warm through the same
// `loadDonor` cache the live spawn code itself calls, not `preloadModel`
const ENEMY_LOOKS = [...Object.values(KIND_FIGURE), ...Object.values(CAPTAINS).flat().map(({ look }) => look)];
const ENEMY_DONORS = [...new Set(ENEMY_LOOKS.flatMap((look) => [look.headDonor, look.bodyDonor]))];

let warmed = false;

/** Requested 2026-07-31: the enemy-donor + dragon-rig half of this warm-up is
 *  a real upfront memory/VRAM spend a player may never need (skeletons/the
 *  dragon are not guaranteed to appear soon, if ever, in a given session) —
 *  skipped at the Performance quality tier, falling back to the pre-existing
 *  LAZY path this warm-up was only ever an optimization layer over
 *  (`loadDonor`/`loadDragonRig` are already called by the live spawn code
 *  regardless, so skipping here is zero-risk, not new logic). Buildable
 *  GLTFs stay unconditionally eager at every tier — cheap, and a build-menu
 *  hitch would be a more visible regression than today's one-time cost. */
export function preloadCommonAssets(preloadEnemyDonors: boolean) {
  if (warmed) return;
  warmed = true;
  for (const url of new Set(BUILDABLES.flatMap(({ made }) => (made ? modelsOf(made) : [])))) preloadModel(url);
  if (!preloadEnemyDonors) return;
  for (const id of ENEMY_DONORS) loadDonor(id).catch(() => {});
  preloadMoulds(); // (what is held in hands comes out of the figures' own files)
  loadDragonRig().catch(() => {});
  // Wave 36 (A8): the black dragon (BlackDragonSiege.tsx) is gated well past
  // the green one, but the same "not guaranteed to appear soon" reasoning
  // this whole function documents applies just as much to warming its rig —
  // same lazy-load fallback either way (loadDragonRig('black') is already
  // called by the live siege code regardless of whether this warm-up runs).
  loadDragonRig('black').catch(() => {});
}
