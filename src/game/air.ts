// The air the player is in: that of the place they are in, or in the open what comes over from the places near by, the more the nearer
// they are. So no edge is to be seen in the sky: it is another one bit by bit, over the last stretch of the road. (Behind a door of its own,
// at a challenge ground or in the arena, it is fair.) The sky, the haze, the light and the weather all ask here.
import { memoLast } from '@/lib/memo';
import { AFTER_THE_STORM, AIRS, FAIR, type Air } from './data/airs';
import { worldEnv } from './env';
import { playerState } from './playerState';
import { farFrom, inRealm, type RealmPlace } from './realm/plan';
import { storm } from './stormNow';

/** from so far off the edge of a place its air comes over (metres) */
const COMES_OVER = 180;
const smoothstep = (from: number, to: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - from) / (to - from))); return t * t * (3 - 2 * t); };

type Mixed = { -readonly [K in keyof Air]: Air[K] extends number ? number : [number, number, number] };
const NUMBERS = (Object.keys(FAIR) as (keyof Air)[]).filter((key): key is Exclude<keyof Air, 'wash' | 'lamp' | 'air'> => typeof FAIR[key] === 'number');

const PLACES = Object.entries(AIRS).flatMap(([id, air]) => (
  // (Cedric's storm comes and goes: what there is of it is one air, and what there is not of it the other)
  air.storm ? [{ id, air, much: (of: number) => of }, { id, air: AFTER_THE_STORM, much: (of: number) => 1 - of }] : [{ id, air, much: () => 1 }]
)) as { id: RealmPlace; air: Air; much: (storm: number) => number }[];

/** the air at a spot, for whoever is in `place`; `from`: how far off a place is felt; `stands`: how much there is of Cedric's storm */
export function airAt(place: string | null, x: number, z: number, from = COMES_OVER, stands = storm.stands): Readonly<Air> {
  if (!inRealm(place)) return FAIR;
  const near = PLACES.map(({ id, air, much }) => ({ air, share: much(stands) * (1 - smoothstep(0, from, farFrom(id, x, z))) })).filter(({ share }) => share > 0);
  if (!near.length) return FAIR;
  // (what is left of it is the open country's; and between two that are both near there may be none left)
  const all = near.reduce((sum, { share }) => sum + share, 0), parts = near.map(({ air, share }) => ({ air, share: share / Math.max(1, all) }));
  if (all < 1) parts.push({ air: FAIR, share: 1 - all });
  const mixed = { wash: [0, 0, 0], lamp: [0, 0, 0], air: [0, 0, 0] } as unknown as Mixed;
  for (const key of NUMBERS) mixed[key] = parts.reduce((sum, { air, share }) => sum + air[key] * share, 0);
  for (const i of [0, 1, 2]) {
    for (const key of ['lamp', 'air'] as const) mixed[key][i] = parts.reduce((sum, { air, share }) => sum + air[key][i] * share, 0);
    // (a color counts as much as it is laid on)
    mixed.wash[i] = mixed.washed > 0 ? parts.reduce((sum, { air, share }) => sum + air.wash[i] * air.washed * share, 0) / mixed.washed : FAIR.wash[i];
  }
  return mixed;
}
const looked = memoLast((place: string | null, x: number, z: number, stands: number) => airAt(place, x, z, COMES_OVER, stands));
/** ...where the player is, for whoever asks in every frame */
export const airHere = (place: string | null): Readonly<Air> => looked(place, playerState.x, playerState.z, storm.stands);

/** how near it is to dawn or dusk, 0 to 1: the hour at which mist lies on the water */
export function twilight(time: number): number {
  const off = Math.min(Math.abs(time - 0.27), Math.abs(time - 0.76));
  return 1 - smoothstep(0.03, 0.1, off);
}
/** the mist that lies in some air at this hour, whatever the weather is */
export const mistIn = (air: Readonly<Air>): number => Math.min(1, air.mist + air.dawnMist * twilight(worldEnv.time));
