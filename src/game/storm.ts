// The storm over Cedric's castle. It stands there from the first day on, by day and by night, and is seen from the homestead: a dark cloud
// over the mountains in the south-west, in which it flickers. Whoever comes nearer has it over them, with thick fog under it
// (data/airs.ts). When Cedric is beaten it goes, and if he gets
// away again it comes back; and it is gone once his castle is taken from him in the war (war.ts).
//
// Here is what it does; components/realm/CedricsStorm.tsx draws it. It has its lightning to itself: that is always over his valley,
// whoever sees it, and one hears it the later the farther off one is. A bolt is one flash and no flicker, and none follows another
// within a few seconds, for the sake of people whom flashes harm (flashes.ts). Whoever has asked for less movement, or for stronger
// contrast, sees the cloud glow up softly and nothing else.
import { audio } from '@/lib/audio';
import { calm } from '@/lib/calm';
import { airHere } from './air';
import { CASTLE_AT } from './data/castles';
import { shelter, worldEnv } from './env';
import { mayFlash } from './flashes';
import { homeGroundY } from './ground';
import { playerState } from './playerState';
import { inRealm } from './realm/plan';
import { useAppStore } from './store/appStore';
import { useGameStore } from './store/gameStore';
import { onSessionReset } from './store/sessionHooks';
import { storm } from './stormNow';
import { isTheBulls } from './war';

/** where it stands, how far it reaches from there, and from what height to what height (metres). (Its middle is his castle.) */
export const STORM = { x: CASTLE_AT['template-05'].x, z: CASTLE_AT['template-05'].z, across: 400, base: 120, top: 390 } as const;

/** One bolt: where it strikes, how strong it is (0 to 1), whether it is a gentle one, and how long ago it was (seconds). */
export interface Bolt { x: number; y: number; z: number; strength: number; gentle: boolean; since: number; nth: number }
let bolt: Bolt | null = null, wait = 4, count = 0;
/** what one still has to hear of them: in how many seconds, how loud */
let thunder: { left: number; loud: number }[] = [];
export const lastBolt = (): Readonly<Bolt> | null => bolt;

/** whether lightning is to come softly, for whoever plays */
export const softLightning = (): boolean => calm() || useAppStore.getState().settings.strongContrast;
/** what a bolt is to the light of the whole sky for them, of what it is otherwise */
export const SOFT_BOLT = 0.12;

/** how long a bolt is to be seen (seconds): a hard one, and a gentle one, which comes up first */
const LASTS = 0.5, GENTLY = 2.4, RISES = 0.8;
/** how much of its light there is now, 0 to 1 */
export function glowOf({ since, strength, gentle }: Readonly<Bolt>): number {
  if (!gentle) return strength * Math.max(0, 1 - since / LASTS) ** 2;
  const up = Math.min(1, since / RISES), down = Math.max(0, 1 - Math.max(0, since - RISES) / (GENTLY - RISES));
  return 0.3 * strength * up * up * (3 - 2 * up) * down * down;
}

/** from one to the next (seconds), at the least and at the most */
const NEXT = { least: 7, most: 20 };
/** none strikes nearer to the player than this, and from here on one hears nothing of them (metres) */
const NEAREST = 70, UNHEARD = 700, FULL = 140, SOUND = 340;

/** a bolt from the cloud to the ground, somewhere in the valley or on the mountains round it */
function strike(share: number): void {
  const way = Math.random() * 2 * Math.PI, off = STORM.across * (0.25 + 0.6 * Math.sqrt(Math.random()));
  let x = STORM.x + Math.sin(way) * off, z = STORM.z + Math.cos(way) * off;
  const far = Math.hypot(x - playerState.x, z - playerState.z);
  if (far < NEAREST) { x += Math.sin(way) * NEAREST * 2; z += Math.cos(way) * NEAREST * 2; }
  const gentle = softLightning(), strong = Math.random() < 0.45 ? 1 : 0.3 + 0.35 * Math.random();
  const strength = gentle ? strong : strong * mayFlash();
  bolt = { x, y: homeGroundY(x, z), z, strength, gentle, since: 0, nth: ++count };
  // where the storm is, it lights the land as any lightning does (env.ts, DayNight.tsx)
  if (share > 0.02) {
    worldEnv.flash = Math.max(worldEnv.flash, share * (gentle ? SOFT_BOLT * strong : strength));
    worldEnv.bolt = Math.atan2(x - playerState.x, z - playerState.z);
  }
  const heard = Math.hypot(x - playerState.x, z - playerState.z), loud = 0.75 * strong * Math.max(0, 1 - Math.max(0, heard - FULL) / (UNHEARD - FULL));
  if (loud > 0.02) thunder.push({ left: heard / SOUND, loud });
}

/** How fast it goes and comes back (a second): in half a minute or so. */
const CHANGES = 1 / 30;
let isBegun = false;

/** One frame of it: `dt` seconds of the game. */
export function stepStorm(dt: number): void {
  const st = useGameStore.getState(), { destination } = st, goal = st.defeatedCedric || !isTheBulls(st) ? 0 : 1;
  storm.stands = isBegun ? storm.stands + Math.max(-CHANGES * dt, Math.min(CHANGES * dt, goal - storm.stands)) : goal;
  isBegun = true;
  if (bolt) {
    bolt.since += dt;
    if (bolt.since > (bolt.gentle ? GENTLY : LASTS)) bolt = null;
  }
  const out = shelter(st);
  thunder = thunder.filter((one) => {
    one.left -= dt;
    if (one.left > 0) return true;
    audio.play('lightning', one.loud * (1 - 0.8 * out));
    return false;
  });
  if (storm.stands < 0.5 || !inRealm(destination)) return; // (nobody sees or hears it behind a door)
  wait -= dt;
  if (wait > 0) return;
  wait = NEXT.least + Math.random() * (NEXT.most - NEXT.least);
  strike(airHere(destination).storm * (1 - out));
}

onSessionReset(() => { bolt = null; wait = 4; thunder = []; isBegun = false; storm.stands = 1; });
