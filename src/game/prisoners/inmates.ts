// The prisoners in the homestead's jails, as one sees them from outside: behind the bars, as many as there is room for there
// (data/jails.ts). They are people of the road (encounters/folk.ts) who go nowhere. Whoever has just been locked up walks in, and
// the door stands open until they are inside; and so it does for whoever breaks out. (In the room of a jail they are drawn by
// components/world/BuildingInteriorRoom.tsx.)
import { audio } from '@/lib/audio';
import { jailDoor } from '../campaignMarch';
import { spotOnPiece, standsAt } from '../data/buildables';
import { JAILS } from '../data/jails';
import { addFolk, go, isOpen, removeFolk } from '../encounters/folk';
import type { Folk, Spot } from '../encounters/types';
import { inSight, navReachable } from '../navgrid';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import { onSessionReset } from '../store/sessionHooks';
import type { PlacedBuilding, Prisoner } from '../types';
import { jailsOf, lookOf } from './rules';

interface Inmate { folk: Folk; jail: PlacedBuilding; spot: number; goesIn?: true }
/** whom one sees, by their number (Prisoner.id) */
const inmates = new Map<number, Inmate>();
/** ...and who is on the way out, and no prisoner any more */
const comingOut = new Set<Inmate>();

/** the player sees them from as near as this, and until he is as far off as that (metres) */
const FROM = 70, UNTIL = 80;
/** how fast they are led to the door, and in by it (metres a second) */
const TO_THE_DOOR = 3, IN = 1.4;
/** the way to the door has to be clear up to so far before its first step (metres) */
const CLEAR_TO = 0.5;

/** (while the player steps out of a house he is still counted as in its room for the rest of that frame) */
function farFrom({ x, z }: PlacedBuilding): number {
  const at = playerState.pendingTeleport ?? playerState;
  return Math.hypot(x - at.x, z - at.z);
}
/** whether that is the same jail where it was: a blow, or a repair, puts another in its place in the list */
const isStill = (now: PlacedBuilding | undefined, was: PlacedBuilding): boolean =>
  !!now && (now === was || Object.values(standsAt(now)).join() === Object.values(standsAt(was)).join());
/** the first spot of a jail that nobody has; -1: they are all taken */
const freeSpot = (jail: PlacedBuilding): number => JAILS[jail.type].seen.findIndex((_, i) => (
  ![...inmates.values()].some((one) => one.jail.id === jail.id && one.spot === i)));

/** Where somebody goes to who is led in, before the door of the jail, or comes from there; undefined if there is no getting there `from`
 *  somewhere: a wall stands close before it, or shuts it off. */
export function doorstep(b: PlacedBuilding, from?: Spot): Spot | undefined {
  const { before, way: [{ x, z }] } = JAILS[b.type], at = standsAt(b), door = spotOnPiece(at, { x, z: z + CLEAR_TO });
  return before.map((spot) => spotOnPiece(at, spot))
    .find((spot) => isOpen(null, spot.x, spot.z) && inSight(spot, door) && (!from || navReachable(from.x, from.z, spot.x, spot.z)));
}

const clang = ({ x, z }: PlacedBuilding): void => audio.playAt('prison_door', x, z, 0.8);

/** Somebody the player has just locked up goes in: round to the door, and through it. (With no way to the door they are in there
 *  at once: stepInmates puts them behind the bars.) */
export function goesIn({ id, jail }: Prisoner, folk: Folk): void {
  const b = jailsOf(useGameStore.getState().buildings).find((one) => one.id === jail), spot = b ? freeSpot(b) : -1;
  const door = b && spot >= 0 && doorstep(b, folk);
  if (!door) {
    removeFolk([folk]);
    if (b) clang(b);
    return;
  }
  const { way, seen } = JAILS[b.type], at = standsAt(b), inmate: Inmate = { folk, jail: b, spot, goesIn: true };
  inmates.set(id, inmate);
  go(folk, [{ x: door.x, z: door.z }], TO_THE_DOOR, () => go(folk, [...way, seen[spot]].map((to) => spotOnPiece(at, to)), IN, () => {
    inmate.goesIn = undefined;
    Object.assign(folk, { post: outOf(b), held: undefined });
    clang(b);
  }));
}

/** Somebody breaks out of a jail, at `pace`: out by the door, and once they stand before it at `at`, `then` goes on. At once, if
 *  nobody sees them, or if the jail has fallen (`falls`). */
export function comesOut(id: number, jail: PlacedBuilding, at: Spot, pace: number, falls: boolean, then: () => void): void {
  const inmate = inmates.get(id);
  inmates.delete(id);
  if (!inmate || inmate.goesIn || falls || useGameStore.getState().interior) {
    if (inmate) removeFolk([inmate.folk]);
    then();
    return;
  }
  if (!doorOf(jail)) clang(jail);
  comingOut.add(inmate);
  const way = JAILS[jail.type].way.map((to) => spotOnPiece(standsAt(jail), to)).reverse();
  go(inmate.folk, [...way, { x: at.x, z: at.z }], pace, () => {
    comingOut.delete(inmate);
    removeFolk([inmate.folk]);
    then();
  });
}

/** which way one looks who looks out by its door */
const outOf = (jail: PlacedBuilding): number => standsAt(jail).turn + Math.PI;

/** One look at who is in the jails about the player. */
export function stepInmates(): void {
  const { prisoners, buildings, destination, interior } = useGameStore.getState(), isHome = !destination;
  if (!isHome && comingOut.size) forget(comingOut); // (they are over the hills by the time he is back)
  if (!prisoners.length && !inmates.size) return;
  const jails = isHome ? jailsOf(buildings) : [];
  for (const [id, { folk, jail, goesIn: walks }] of inmates) {
    const isThere = prisoners.some((p) => p.id === id && p.jail === jail.id);
    // (nobody walks on while the player is in a room: whoever was on the way in is in when he comes out)
    if (isThere && isStill(jails.find((b) => b.id === jail.id), jail) && (interior ? !walks : farFrom(jail) < UNTIL)) continue;
    inmates.delete(id);
    removeFolk([folk]);
  }
  if (interior) return;
  for (const p of prisoners) {
    const jail = !inmates.has(p.id) && jails.find((b) => b.id === p.jail), spot = jail ? freeSpot(jail) : -1;
    if (!jail || spot < 0 || farFrom(jail) > FROM) continue;
    const at = spotOnPiece(standsAt(jail), JAILS[jail.type].seen[spot]);
    const folk = addFolk({ name: p.name, what: 'your prisoner', look: lookOf(p) }, at, null, outOf(jail));
    folk.y = at.y;
    inmates.set(p.id, { folk, jail, spot });
  }
}

/** how far open the door of a jail stands: 0 shut, 1 open (for Cedric too, whom Richard has marched in: game/campaignMarch.ts) */
export const doorOf = (jail: PlacedBuilding): number => (
  [...[...inmates.values()].filter((one) => one.goesIn), ...comingOut].some((one) => one.jail.id === jail.id) ? 1 : jailDoor(jail));

function forget(those: Map<number, Inmate> | Set<Inmate>): void {
  removeFolk([...those.values()].map(({ folk }) => folk));
  those.clear();
}
onSessionReset(() => { forget(inmates); forget(comingOut); });
