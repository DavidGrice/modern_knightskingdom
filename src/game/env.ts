'use client';

// Shared mutable world-environment state, updated by the DayNight/Weather
// systems each frame and read by lighting, sky, wildlife, audio and gameplay
// (no store churn — these change every frame).

import { exposeDebug } from '@/lib/debugHooks';

export const worldEnv = {
  /** 0..1 time of day: 0 = midnight, 0.25 = dawn, 0.5 = noon, 0.75 = dusk */
  time: 0.3,
  /** seconds for a full day */
  dayLength: 720,
  /** 0 = full day, 1 = full night (smoothed) */
  night: 0,
  /** 0..1 rain amount (fades in/out) */
  rain: 0,
  /** true while a rain spell is active (target for the fade) */
  raining: false,
  /** 0..1 mist/fog weather amount (fades in/out, independent of rain) */
  mist: 0,
  /** true while a mist spell is active (target for the fade) */
  misting: false,
  /** 0..1: how far under the ground one looks from, in a place that has both: a mine, a barrow. The place itself says so, and
   *  takes it back when it is left; the light and the haze of the day give way to the dark by it (DayNight.tsx). */
  under: 0,
  /** transient lightning flash 0..1, decays fast */
  flash: 0,
  /** from which side the last bolt came: radians from the south to the east */
  bolt: 0,
  /** advance clock? (paused in menus) */
  running: true,
  /** gameClock.now() timestamp the Night-Vision Brew's effect ends, 0 = inactive */
  nightVisionUntil: 0,
  /** full in-game days elapsed (see DayNight.tsx), drives seasons */
  dayCount: 0,
};

/** Spring/Summer/Autumn/Winter, ~`DAYS_PER_SEASON` in-game days each — a
 *  full "year" is a session-scale arc (with the default 12-minute day, about
 *  2.4 real hours), not tied to any real-world calendar. */
const DAYS_PER_SEASON = 3;
export function seasonOf(dayCount: number): number {
  return Math.floor(dayCount / DAYS_PER_SEASON) % 4;
}

exposeDebug('__kkenv', worldEnv);

/** How far whoever looks is out of the rain and the snow, 0 to 1: under the ground, or in the room of a building, where it is dry. */
export const shelter = ({ interior, destination }: { interior: string | null; destination: string | null }): number => (interior && !destination ? 1 : worldEnv.under);

export function nightFactor(time: number, winterBias = 0): number {
  // sun elevation: sin curve peaking at noon; night when below horizon
  const elev = Math.sin((time - 0.25) * Math.PI * 2);
  // smooth twilight band; winterBias nudges the whole curve up, widening
  // the night window (and narrowing the effective daylight one) rather than
  // reworking the fixed day-length clock itself for a seasonal variant
  return Math.min(1, Math.max(0, 0.5 - elev * 2.2 + winterBias));
}

/** The hour as a clock says it, which goes on by so many minutes at a time. */
export function clockLabel(time: number, step = 1): string {
  const minutes = Math.floor((time * 24 * 60) / step + 1e-6) * step; // (a whole one may come out a hair short)
  return [minutes / 60, minutes % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');
}
/** The day and the hour as they are told while one plays: ten minutes at a time, for a day is over within a few minutes, and a clock
 *  that says each of them would race. */
export const dateLabel = (dayCount: number, time: number): string => `Day ${dayCount + 1}, ${clockLabel(time, 10)}`;

/** red, green and blue, for the strength of light */
export type RGB = [red: number, green: number, blue: number];

/** The light of an hour. A face that gets 3 of light shows its colour as it is (graphics are drawn for a screen that way:
 *  a third of all light a dull face throws back is what comes to one eye), and one in the shade by day gets half of that. */
interface Hour {
  t: number;
  /** of the lamp in the sky: the sun, and from the moment that is down the moon. Neither gives any as it rises or sets. */
  lamp: RGB;
  /** of all the rest of the sky */
  air: RGB;
  /** on the painted sky itself: 1 is as it was painted */
  sky: RGB;
}

const HOURS: readonly Hour[] = [
  { t: 0,    lamp: [0.34, 0.46, 0.8],  air: [0.2, 0.25, 0.42],  sky: [0.06, 0.07, 0.16] },
  { t: 0.22, lamp: [0.34, 0.46, 0.8],  air: [0.22, 0.27, 0.45], sky: [0.1, 0.09, 0.2] },
  { t: 0.25, lamp: [0, 0, 0],          air: [0.72, 0.63, 0.7],  sky: [0.5, 0.37, 0.325] },
  { t: 0.28, lamp: [2.1, 1.35, 0.8],   air: [1.2, 1, 0.95],     sky: [0.9, 0.65, 0.45] },
  { t: 0.35, lamp: [2.25, 2.1, 1.86],  air: [1.57, 1.66, 1.84], sky: [1, 1, 1] },
  { t: 0.65, lamp: [2.25, 2.14, 1.92],  air: [1.57, 1.66, 1.84], sky: [1, 1, 1] },
  { t: 0.72, lamp: [2.1, 1.2, 0.65],   air: [1.25, 0.98, 0.88], sky: [0.95, 0.55, 0.4] },
  { t: 0.75, lamp: [0, 0, 0],          air: [0.72, 0.63, 0.7],  sky: [0.525, 0.32, 0.3] },
  { t: 0.78, lamp: [0.34, 0.46, 0.8],  air: [0.22, 0.27, 0.45], sky: [0.1, 0.09, 0.2] },
  { t: 1,    lamp: [0.34, 0.46, 0.8],  air: [0.2, 0.25, 0.42],  sky: [0.06, 0.07, 0.16] },
];

function hourAt(time: number): Omit<Hour, 't'> {
  const next = Math.max(1, HOURS.findIndex(({ t }) => t >= time)), a = HOURS[next - 1], b = HOURS[next];
  const share = (time - a.t) / (b.t - a.t);
  const between = (of: 'lamp' | 'air' | 'sky') => a[of].map((v, i) => v + (b[of][i] - v) * share) as RGB;
  return { lamp: between('lamp'), air: between('air'), sky: between('sky') };
}

export interface Light {
  lamp: RGB;
  /** which way the lamp stands: a metre from here to there */
  from: readonly [x: number, y: number, z: number];
  air: RGB;
}

/** how high the sun stands at noon, over the south, and so the full moon at midnight */
const NOON = 57 * Math.PI / 180;

/** The light under the open sky just now. The sun rises in the east, and goes down in the west as the moon rises. */
export function daylight(): Light {
  const { lamp, air } = hourAt(worldEnv.time), { rain, flash } = worldEnv;
  const up = Math.sin((worldEnv.time - 0.25) * Math.PI * 2);
  const dark = up < 0, struck = dark ? Math.max(0, flash - HANDS_OVER) / (1 - HANDS_OVER) : 0;
  const lit = air.map((v) => v * (1 - rain * 0.2) + flash * (dark ? BY_NIGHT.air : 3.5)) as RGB;
  // By night a bolt lights everything from its own side, and for that moment throws hard shadows. The game has one lamp in its sky:
  // it is the bolt's until that has all but died down, and then the moon's again, which comes up from nothing as the bolt's goes.
  if (struck > 0) return { lamp: BY_NIGHT.bolt.map((v) => v * struck) as RGB, from: boltFrom(), air: lit };
  const moon = dark ? 1 - Math.min(1, flash / HANDS_OVER) : 1;
  return { lamp: lamp.map((v) => v * (1 - rain * 0.7) * moon) as RGB, from: skyLamp(), air: lit }; // clouds let little of the lamp through, and most of the rest
}

/** which way the sun or the moon stands */
function skyLamp(): Light['from'] {
  const turn = (worldEnv.time - 0.25) * Math.PI * 2, up = Math.sin(turn);
  return [Math.cos(turn) * (up < 0 ? -1 : 1), Math.abs(up) * Math.sin(NOON), Math.abs(up) * Math.cos(NOON)];
}

/** the light of a bolt by night: its own, from where it is, and what the whole sky throws back of it; and how much of a flash is left
 *  when the moon has its lamp back */
const BY_NIGHT = { bolt: [2.5, 2.7, 3.1], air: 1.4 } as const, HANDS_OVER = 0.15;
/** how high over the land it is (radians) */
const BOLT_UP = 0.62;
const boltFrom = (): Light['from'] => [Math.sin(worldEnv.bolt) * Math.cos(BOLT_UP), Math.sin(BOLT_UP), Math.cos(worldEnv.bolt) * Math.cos(BOLT_UP)];

/** Where the light in the sky stands, for a compass: so many degrees from north, as a clock goes (90 as it rises, 270 as it sets);
 *  and whether it is the moon. Null where one does not see it, under the ground. */
export function hourInTheSky(): { bearing: number; night: boolean } | null {
  if (worldEnv.under >= 0.5) return null;
  const [x, , z] = skyLamp();
  return { bearing: ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360, night: worldEnv.time < 0.25 || worldEnv.time >= 0.75 };
}

/** No daylight comes where there is a roof: there it is the same at any hour, and what more there is comes of fires. Under the ground
 *  that is most of it: without a torch one just makes out the walls and whoever stands before them, about half as well as at midnight
 *  in the open. */
export const ROOFED: Record<'room' | 'crypt', Light> = {
  room: { lamp: [1.3, 1.12, 0.88], from: [-0.42, 0.76, -0.5], air: [0.85, 0.76, 0.64] },
  crypt: { lamp: [0.14, 0.17, 0.23], from: [0.35, 0.86, 0.37], air: [0.14, 0.16, 0.2] },
};

/** The light on the sky just now, and on the haze the land ends in: the hour's, less of it in the rain, and more in a
 *  flash of lightning. */
export function skyLight(): RGB {
  const { sky } = hourAt(worldEnv.time);
  const dim = 1 - worldEnv.rain * 0.55;
  const flash = worldEnv.flash * 0.5;
  return [Math.min(1, sky[0] * dim + flash), Math.min(1, sky[1] * dim + flash), Math.min(1, sky[2] * dim + flash)];
}

/** Metres from the eye: from `near` on the land fades, and from `far` on there is nothing but haze. On a clear day one sees the
 *  mountains of the next worlds from the homestead, and those of the farthest from their nearest neighbours. */
export const HAZE = {
  clear: { near: 400, far: 2400 },
  rain: { near: 60, far: 240 },
  mist: { near: 40, far: 120 },
  /** under the ground, in any weather: the dark, which the light of a fire two rooms off just comes through */
  crypt: { near: 10, far: 75 },
} as const;

/** how far one sees in the weather just now, where on a clear day it is `reach` of how far one sees at home */
export function hazeReach(reach = 1): { near: number; far: number } {
  const closed = (end: 'near' | 'far'): number => {
    const { rain, mist } = worldEnv, fair = HAZE.clear[end] * reach, wet = fair + (HAZE.rain[end] - fair) * rain;
    return wet + (Math.min(wet, HAZE.mist[end]) - wet) * mist;
  };
  return { near: closed('near'), far: closed('far') };
}
