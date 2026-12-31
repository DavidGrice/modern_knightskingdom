// The air of each place of the realm: the sky over it, the light in it, and what falls out of it. The open country and the homestead have
// FAIR, which is the original's own, and every place is a little (or a good deal) different from that. Between two of them it goes over
// from the one into the other (air.ts). What stands under these skies keeps the colors it was given: no light is stronger here than a
// tenth more or less than anywhere else, but for the gloom about the Rival Castle.
import type { RealmPlace } from '../realm/plan';

type Color = readonly [red: number, green: number, blue: number];

export interface Air {
  /** how much of the painted sky is the one with the high mountains (skies.ts), 0 to 1 */
  mountains: number;
  /** the color that the sky and the haze are steeped in, as strong as light is (not as a screen counts), and how much, 0 to 1 */
  wash: Color;
  washed: number;
  /** what is left of the sun or the moon, and of the light of the sky */
  lamp: Color;
  air: Color;
  /** how far one sees on a clear day, as a share of how far one does at home */
  reach: number;
  /** how likely showers are, of how likely they are at home */
  wet: number;
  /** how much of what falls is snow at any time of the year, 0 to 1, and how much of it falls all the time */
  snow: number;
  falls: number;
  /** the mist there always is, and how much more of it lies there about dawn and dusk */
  mist: number;
  dawnMist: number;
  /** how much of a storm stands over it, 0 to 1: Cedric's (game/storm.ts) */
  storm: number;
}

export const FAIR: Air = {
  mountains: 0, wash: [0.5, 0.62, 0.7], washed: 0, lamp: [1, 1, 1], air: [1, 1, 1], reach: 1, wet: 1, snow: 0, falls: 0, mist: 0, dawnMist: 0, storm: 0,
};

export const AIRS: Readonly<Record<RealmPlace, Air>> = {
  // King Leo's own weather: clear, and a little golden
  'template-01': { ...FAIR, wash: [0.93, 0.76, 0.46], washed: 0.32, lamp: [1.06, 1.01, 0.93], wet: 0.6 },
  // the high blue sky of a feast day
  'template-02': { ...FAIR, wash: [0.13, 0.41, 0.8], washed: 0.5, lamp: [1.04, 1.02, 1], wet: 0.5 },
  // the river smokes in the morning, and again as the sun goes down
  'template-03': { ...FAIR, wash: [0.68, 0.8, 0.82], washed: 0.4, dawnMist: 0.6, wet: 1.2 },
  // the smoke of a camp that has been there for too long
  'template-04': { ...FAIR, wash: [0.46, 0.33, 0.19], washed: 0.68, lamp: [0.98, 0.93, 0.85], reach: 0.6, mist: 0.12 },
  // it is never quite day about Cedric: a storm stands over his castle, and the fog under it is so thick that one is before the gate
  // before one has seen all of the towers
  'template-05': { ...FAIR, wash: [0.04, 0.041, 0.054], washed: 0.93, lamp: [0.36, 0.36, 0.44], air: [0.52, 0.52, 0.6], reach: 0.5, wet: 1.8, mist: 0.9, storm: 1 },
  // the far south, where every hour is a little like evening
  'template-06': { ...FAIR, wash: [0.82, 0.46, 0.53], washed: 0.45, lamp: [1.05, 0.98, 0.94], wet: 0.8 },
  // winter, at any time of the year
  'template-07': { ...FAIR, mountains: 1, wash: [0.74, 0.83, 0.92], washed: 0.6, lamp: [0.95, 1, 1.06], air: [1, 1.03, 1.08], reach: 0.8, snow: 1, falls: 0.38 },
  // green and still, with something in the hollows that does not lift
  'template-08': { ...FAIR, wash: [0.31, 0.38, 0.23], washed: 0.68, lamp: [0.95, 0.98, 0.9], reach: 0.7, mist: 0.2, dawnMist: 0.35 },
  'queens-gardens': { ...FAIR, wash: [1, 0.8, 0.6], washed: 0.24, lamp: [1.04, 1.01, 0.96], wet: 0.5 },
  // the cold clear blue over the hill of the mine
  'jewel-deeps': { ...FAIR, wash: [0.25, 0.35, 0.72], washed: 0.5, lamp: [0.98, 1, 1.04] },
  // very high and very clear, as if there were more sky here than elsewhere
  'builders-field': { ...FAIR, wash: [0.3, 0.55, 0.95], washed: 0.34, lamp: [1.03, 1.02, 0.98], reach: 1.1, wet: 0.8 },
  // one does not see far here, and would rather not
  'barrow-moor': { ...FAIR, wash: [0.36, 0.42, 0.42], washed: 0.78, lamp: [0.88, 0.92, 0.94], reach: 0.5, wet: 1.6, mist: 0.3, dawnMist: 0.35 },
  // green light, as under leaves
  'hollow-wood': { ...FAIR, wash: [0.36, 0.55, 0.26], washed: 0.55, lamp: [0.93, 1, 0.88], air: [0.96, 1.02, 0.94], reach: 0.7, wet: 1.1, dawnMist: 0.3 },
  // the light over warm water
  'amber-coast': { ...FAIR, wash: [0.98, 0.8, 0.5], washed: 0.28, lamp: [1.08, 1.02, 0.92], reach: 1.15, wet: 0.5 },
  // salt in the air, and a little mist before the sun is up
  'lantern-harbor': { ...FAIR, wash: [0.55, 0.72, 0.8], washed: 0.35, lamp: [1.03, 1.01, 0.97], wet: 1.2, dawnMist: 0.5 },
  // smoke, and the red of the fire on it
  'ember-isle': { ...FAIR, wash: [0.42, 0.17, 0.1], washed: 0.72, lamp: [1, 0.9, 0.85], air: [1.02, 0.94, 0.9], reach: 0.7, wet: 0.6, mist: 0.06 },
};

/** The Rival Castle once Cedric is beaten, and as long as he is: the storm has gone, and what is left is a gray day. */
export const AFTER_THE_STORM: Air = {
  ...FAIR, wash: [0.3, 0.33, 0.38], washed: 0.7, lamp: [0.88, 0.88, 0.9], air: [0.94, 0.94, 0.97], reach: 0.7, wet: 1.4, mist: 0.1, dawnMist: 0.25,
};
