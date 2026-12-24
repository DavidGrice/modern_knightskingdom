// G-15a · the outlaws' hideouts: where the two bands lie up. Only the places and the names are here; how a band grows and
// what it does with its strength is game/hideouts.ts, what is saved of it types/world.ts's Hideout.
//
// Two away destinations on purpose (data/validate.ts holds them to it): not Cedric's (OD-20: the bands are outlaws to
// every house), not one where a settlement can be founded, not a challenge ground. Each spot is the middle of a square
// of SITE_HALF either way — room for a camp and, later, a stronghold of castle-set walls (G-15b) — on ground the
// destination's walkable rects cover, clear of the arrival, the residents, the guild's hall and all the bake has
// standing. Measured live on the bake (2026-12-14, every metre): level to 2 mm over those 40 m, at y 14.33 at The River
// Landing and y 15.69 at The Sister Keep (world (1605, 1025) and (2556, 1072) at today's scale), open grass both.
import { resolveDestPoint, WORLD_DESTINATION_BY_ID } from './worlds';

export interface HideoutSite {
  /** the band's id: its point of interest's on the travel map (data/cast/presence.ts) */
  id: string;
  /** the destination it lies at, and the key of its saved record (one band to a destination) */
  destination: string;
  /** the band's name, as a sentence has it: "the Reed Wolves" */
  band: string;
  /** the spot, a destination-LOCAL point (data/worlds.ts's resolveDestPoint) */
  x: number;
  z: number;
  /** the middle of the destination's bake in that bake's own local units, which its recentring takes off (worlds.ts's
   *  2026-08-25 note) — measured live (getBakeOffset over the scale, turned round), so that the spot can be held against
   *  the walkable rects (templateWalkableFootprint.ts), kept in the bake's own space, with no bake loaded */
  bakeCentre: { x: number; z: number };
  /** G-15b · the height of its level ground in the world, which its stronghold's walls stand on (game/strongholds.ts) —
   *  measured live on the bake at today's scale, as the spot was (scripts' w771_site.mjs: the middle, and within 2 mm
   *  over the whole square), since a bake that is not loaded has no ground to ask */
  groundY: number;
}

export const HIDEOUTS: HideoutSite[] = [
  // the meadow south of the river, under the wooded hills: 106 m from the dock's arrival
  {
    id: 'reed_wolves', destination: 'template-03', band: 'the Reed Wolves', x: 66.667, z: 333.333,
    bakeCentre: { x: 1648.113, z: 1243.335 }, groundY: 14.334,
  },
  // the valley's east side, under the trees: 112 m from the arrival, past Storm's Battle Dome
  {
    id: 'broken_lances', destination: 'template-06', band: 'the Broken Lances', x: 746.667, z: 960,
    bakeCentre: { x: 898.674, z: 524.694 }, groundY: 15.693,
  },
];

export const HIDEOUT_AT: Record<string, HideoutSite> = Object.fromEntries(HIDEOUTS.map((h) => [h.destination, h]));

/** metres either way of a hideout's middle that its ground takes */
export const SITE_HALF = 20;

/** where a hideout's middle is in the world */
export function hideoutSpot(site: HideoutSite): { x: number; z: number } {
  return resolveDestPoint(WORLD_DESTINATION_BY_ID[site.destination], site.x, site.z);
}

/** G-15b · a band's camp, in its own plan about the hideout's middle — turned as its stronghold is (strongholds.ts's
 *  strongholdRot: the plan's +z faces the arrival) — where its fire burns */
export const CAMP_FIRE: [number, number] = [0, 2];

/** G-16a · what of a camp the player puts to the torch to burn it out (components/world/HideoutCamp.tsx draws them): its
 *  three tents, each facing the fire, and its two piles of stores — the crates, and the barrels. 77.2's camp has no
 *  stockade to burn: these are its stockade's part. */
export interface CampPart {
  id: string;
  /** where it stands in the camp's plan */
  at: [number, number];
  /** what the prompt calls it: "Set the tent alight" */
  name: string;
}
export const CAMP_PARTS: CampPart[] = [
  { id: 'tent_w', at: [-6.5, -3.5], name: 'the tent' },
  { id: 'tent_n', at: [0, -6.5], name: 'the tent' },
  { id: 'tent_e', at: [6.5, -3.5], name: 'the tent' },
  { id: 'crates', at: [4.85, -0.05], name: 'the stores' },
  { id: 'barrels', at: [-2.45, -1.95], name: 'the barrels' },
];
