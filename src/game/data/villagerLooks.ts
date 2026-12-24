// Homestead folk appearance (2026-07-20). Every villager/defender used to be
// rendered with a hardcoded `minifiggenericgood00` head AND torso — one face
// for the entire settlement, and an all-male one at that. Looks are now:
//
//   • DERIVED from the villager's id by default (a pure function, same
//     "never persist what you can re-derive" rule `attrsOf` already follows,
//     so existing saves get a varied homestead with zero migration), and
//   • OVERRIDABLE per villager via `Villager.look`, which is what the roster's
//     appearance editor writes — only the fields the player actually changed
//     are stored, so an untouched villager still tracks the derived default.
//
// The face/crest donors here are the same cosmetic pool the player's own
// creator draws from (data/minifigs.ts's FACE_OPTIONS/CREST_OPTIONS), and
// carry no rank or story meaning — see that file's header note.
import { PALETTE_SWATCHES, type Gender } from './minifigs';
import type { CharacterConfig, Villager } from '../types';
import { hashId } from '@/lib/rng';

interface VillagerLook {
  headDonor?: string;
  bodyDonor?: string;
  armColor?: number;
  handColor?: number;
  legColor?: number;
  hipColor?: number;
}

/** Faces and crests of the homestead. Any head may sit on any torso (lib/rig/figures.ts knows where the neck of each
 *  is); they come in pairs here so that a villager's face and dress go together. */
export const VILLAGER_LOOKS: { headDonor: string; bodyDonor: string; gender: Gender }[] = [
  { headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00', gender: 'male' },
  { headDonor: 'minifiggenericbad00', bodyDonor: 'minifiggenericbad00', gender: 'male' },
  { headDonor: 'minifigjohnmayne00', bodyDonor: 'minifigjohnmayne00', gender: 'male' },
  { headDonor: 'minifigweezil00', bodyDonor: 'minifigweezil00', gender: 'male' },
  { headDonor: 'minifigrichardstrong00', bodyDonor: 'minifigrichardstrong00', gender: 'male' },
  { headDonor: 'minifigqueenleonora00', bodyDonor: 'minifigqueenleonora00', gender: 'female' },
  { headDonor: 'minifigprincessstorm00', bodyDonor: 'minifigprincessstorm00', gender: 'female' },
];

const swatch = (n: number) => PALETTE_SWATCHES[n % PALETTE_SWATCHES.length];

/** the look a villager has before the player edits anything — pure in `id` */
export function defaultLookOf(id: string): Required<VillagerLook> {
  const h = hashId(id);
  const base = VILLAGER_LOOKS[h % VILLAGER_LOOKS.length];
  return {
    headDonor: base.headDonor,
    bodyDonor: base.bodyDonor,
    armColor: swatch(h),
    handColor: 18, // classic minifig yellow hands, same as the player's default
    legColor: swatch(h + 7),
    hipColor: swatch(h + 11),
  };
}

/** full render config for a villager: derived default + any saved overrides */
export function villagerConfig(v: Villager): CharacterConfig {
  const base = defaultLookOf(v.id);
  return { name: v.name, ...base, ...(v.look ?? {}) };
}
