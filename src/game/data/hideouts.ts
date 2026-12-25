// G-15a · the outlaws' hideouts: where the two bands lie up. Only the places and the names are here; how a band grows and
// what it does with its strength is game/hideouts.ts, what is saved of it types/world.ts's Hideout.
//
// Two away destinations on purpose (data/validate.ts holds them to it): not Cedric's (OD-20: the bands are outlaws to
// every house), not one where a settlement can be founded, not a challenge ground. Each spot is the middle of a square
// of SITE_HALF either way — room for a camp and, later, a stronghold of castle-set walls (G-15b) — on level ground one can
// walk to (data/places.test.ts holds it to that, as it does whoever lives there), open grass, clear of the arrival, the
// residents, the guild's hall and all the landscape has standing.
import type { SetDown } from './dressing';
import { resolveDestPoint, WORLD_DESTINATION_BY_ID } from './worlds';

export interface HideoutSite {
  /** the band's id: its point of interest's on the travel map (data/cast/presence.ts) */
  id: string;
  /** the destination it lies at, and the key of its saved record (one band to a destination) */
  destination: string;
  /** the band's name, as a sentence has it: "the Reed Wolves" */
  band: string;
  /** the spot, in the landscape's own units from its middle (data/places.ts) */
  x: number;
  z: number;
  /** G-15b · the height of its level ground in the world, which its stronghold's walls stand on (game/strongholds.ts):
   *  written down, since a landscape that is not loaded has no ground to ask */
  groundY: number;
}

export const HIDEOUTS: HideoutSite[] = [
  // the meadow south of the river, under the wooded hills: 117 m from the road the traveller arrives on
  { id: 'reed_wolves', destination: 'template-03', band: 'the Reed Wolves', x: -66.667, z: 333.333, groundY: 14.334 },
  // the valley's west side, under the trees, behind the bend of the dry river: 82 m from the arrival
  { id: 'broken_lances', destination: 'template-06', band: 'the Broken Lances', x: -746.667, z: 960, groundY: 15.693 },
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

/** G-16a · what of a camp the player puts to the torch to burn it out: its three tents, each facing the fire, and its two
 *  piles of stores — the crates, and the barrels. 77.2's camp has no stockade to burn: these are its stockade's part. */
export interface CampPart {
  id: string;
  /** where it stands in the camp's plan */
  at: [number, number];
  /** what the prompt calls it: "Set the tent alight" */
  name: string;
  /** what it is of, about its middle */
  of: SetDown[];
}
const tent = (id: string, [x, z]: [number, number], colour: string): CampPart => (
  { id, at: [x, z], name: 'the tent', of: [{ what: 'tent', x: 0, z: 0, yaw: Math.atan2(CAMP_FIRE[0] - x, CAMP_FIRE[1] - z), colour }] }
);
export const CAMP_PARTS: CampPart[] = [
  tent('tent_w', [-6.5, -3.5], '#b9a47c'),
  tent('tent_n', [0, -6.5], '#9c8a68'),
  tent('tent_e', [6.5, -3.5], '#a8956f'),
  {
    id: 'crates', at: [4.85, -0.05], name: 'the stores',
    of: [{ what: 'chest', x: -0.5, z: -0.55, yaw: 0.4 }, { what: 'crate', x: 0.7, z: 0.95, yaw: 1.2 }],
  },
  {
    id: 'barrels', at: [-2.45, -1.95], name: 'the barrels',
    of: [{ what: 'barrel', x: -0.4, z: 0.35 }, { what: 'barrel', x: 0.4, z: -0.35, yaw: 0.8 }],
  },
];

/** ...and where its men have their weapons: on the original's own stand for the Bull's */
export const CAMP_ARMOURY: SetDown[] = [{ what: 'armoury', x: -4.2, z: 3.2, yaw: Math.PI / 2 }];
