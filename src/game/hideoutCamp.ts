// G-16a · what there is of an outlaw band's camp (data/hideouts.ts has its plan): whether a part of it stands, burns or is
// burnt down. The fire of an assault that is under way is kept here; hideoutAssault.ts sets it and lets it burn on, and what
// is drawn there (components/world/) and stands in the way there (scenery.ts) goes by it.
import { CAMP_PARTS, type HideoutSite } from './data/hideouts';
import { hideoutOf, quietFor } from './hideouts';
import { onSessionReset } from './store/sessionHooks';
import type { Hideout } from './types';

/** seconds a part of the camp burns before it is left charred */
export const BURN_SECONDS = 8;

/** the camp's parts set alight in the assault under way, by CAMP_PARTS id: the seconds each still burns, 0 once it is
 *  charred, none for a part standing — and the band's destination it is at */
export const campBurn: { site: string | null; parts: Record<string, number> } = { site: null, parts: {} };

export function resetCampBurn(): void {
  campBurn.site = null;
  campBurn.parts = {};
}
onSessionReset(resetCampBurn);

export type PartState = 'standing' | 'burning' | 'charred';

/** How each part of the camp at a hideout is, in the order of CAMP_PARTS: all charred while a band that was burnt out keeps
 *  quiet, and none of them there at all when it is scattered. */
export function campParts({ destination }: HideoutSite, { hideouts, dayCount }: { hideouts: readonly Hideout[]; dayCount: number }): PartState[] {
  const band = hideoutOf(hideouts, destination);
  if (!band) return [];
  if (quietFor(band, dayCount) > 0) return CAMP_PARTS.map(() => 'charred');
  if (band.strength <= 0) return [];
  return CAMP_PARTS.map(({ id }) => {
    const left = campBurn.site === destination ? campBurn.parts[id] : undefined;
    return left === undefined ? 'standing' : left > 0 ? 'burning' : 'charred';
  });
}
