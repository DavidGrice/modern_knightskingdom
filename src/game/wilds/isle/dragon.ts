// The dragon of the Ember Isle, asleep on its gold. It hears whoever comes near: one who runs at once, one who walks after a while, and
// nobody who stands still. Awake, it stays where it is and breathes fire at whoever is in reach, until they have been gone for a while.
//
// Stepped by what draws it (components/places/IsleDragon.tsx). It is nobody's to kill: neither arrow nor sword gets through to it here.
import { onSessionReset } from '../../store/sessionHooks';

/** how far off it hears anybody, how far its fire reaches, and beyond what it lets them go (metres) */
export const HEARS = 36, REACHES = 44, FORGETS = 62;
/** how fast one goes who only walks (metres a second), and what is as good as standing still */
const WALKS = 4.6, STILL = 0.6;
/** how much of its sleep each takes, in a second right beside it, and how much of it comes back while there is nothing to be heard */
const LOUD = 0.55, SOFT = 0.115, AGAIN = 0.085;
/** what it hears of somebody who takes from its bed: gold slides */
export const GOLD_SLIDES = 0.42;
/** seconds between two breaths, before the first of them, from its beginning until the fire is there, and until it lies down again */
const EVERY = 3.4, FIRST = 1.5, STRIKES = 0.75;
export const CALM_AFTER = 7;
/** how near to the middle of the fire one is burned (metres), and by how much */
export const BURNS = 2.6, BURNED = 4;

type Spot = { x: number; z: number };
/** `wakes`: how much of its sleep is gone, 0 to 1 */
export const dragon: { wakes: number; isAwake: boolean; next: number; away: number; fire: { x: number; z: number; in: number } | null } = { wakes: 0, isAwake: false, next: 0, away: 0, fire: null };
export function forgetDragon(): void { Object.assign(dragon, { wakes: 0, isAwake: false, next: 0, away: 0, fire: null }); }
onSessionReset(forgetDragon);

export type News = 'stirs' | 'blinks' | 'wakes' | 'breathes' | 'burns' | 'sleeps';
/** at how much of it one is told */
const STIRS = 0.4, BLINKS = 0.75;

/** something falls down beside it */
export function rouse(by: number): void { if (!dragon.isAwake) dragon.wakes = Math.min(1, dragon.wakes + by); }

/** One frame: the player is at `at`, `far` metres from it, and goes so fast. Says what there is to be seen, heard or felt of that. */
export function stepDragon(dt: number, at: Spot, far: number, pace: number): News | null {
  if (!dragon.isAwake) {
    const was = dragon.wakes, near = Math.max(0, 1 - far / HEARS), noise = pace < STILL ? 0 : pace > WALKS ? LOUD : SOFT;
    dragon.wakes = Math.max(0, Math.min(1, was + dt * (near && noise ? noise * (0.35 + 0.65 * near) : -AGAIN)));
    if (dragon.wakes >= 1) {
      Object.assign(dragon, { isAwake: true, next: FIRST, away: 0, fire: null });
      return 'wakes';
    }
    return was < BLINKS && dragon.wakes >= BLINKS ? 'blinks' : was < STIRS && dragon.wakes >= STIRS ? 'stirs' : null;
  }
  const { fire } = dragon;
  if (fire && (fire.in -= dt) <= 0) {
    dragon.fire = null;
    if (Math.hypot(fire.x - at.x, fire.z - at.z) < BURNS) return 'burns';
  }
  dragon.away = far > FORGETS ? dragon.away + dt : 0;
  if (dragon.away > CALM_AFTER) { forgetDragon(); return 'sleeps'; }
  if ((dragon.next -= dt) > 0 || far > REACHES) return null;
  dragon.next = EVERY;
  dragon.fire = { ...at, in: STRIKES };
  return 'breathes';
}
