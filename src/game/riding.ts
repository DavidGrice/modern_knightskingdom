'use client';

// Horse riding state: which wild horse is mounted and shared horse mobs.
// Horse positions are mutated in place (no store churn); the Wildlife horses
// and the player's own code (game/interaction/'s findTarget and performAction,
// game/playerPhysics/locomotion.ts) both read/write these objects.

import { exposeDebug } from '@/lib/debugHooks';
import { SADDLE_Y } from '@/lib/horses';
import { EYE_HEIGHT } from './data/world';
import { figureTurn } from './facing';
import { onCrossing } from './realm/crossing';

export interface HorseMob {
  id: string;
  url: string; // which catalog model/color this instance renders — carried
  // into ridingState on mount so the mounted view matches (see MountedHorse.tsx)
  /** the place it is in: a destination's id, or null for the homestead and the open country. It is another one only when somebody
   *  rides it there — see horseIsHere below */
  world: string | null;
  /** the place it comes from: whose it is */
  from: string | null;
  x: number; z: number;
  /** how high over the ground it stands (metres): on the straw of its stall */
  y: number;
  /** how far it is turned, as it is drawn: 0 looks along +z (a model's turn, not a look: facing.ts) */
  yaw: number;
  tx: number; tz: number;
  pause: number;
  soundIn: number;
  homeX: number; homeZ: number;
  mounted: boolean;
  /** its rider took it out, and has not brought it back to a stable: it grazes wherever they left it, though a stall of its
   *  own waits for it (stalls.ts) */
  out: boolean;
}

export const horses: Record<string, HorseMob> = {};

export function registerHorse(id: string, url: string, x: number, z: number, world: string | null = null): HorseMob {
  if (!horses[id]) {
    horses[id] = {
      id, url, world, from: world, x, y: 0, z, yaw: Math.random() * Math.PI * 2,
      tx: x, tz: z, pause: 3 + Math.random() * 5,
      soundIn: 10 + Math.random() * 20,
      homeX: x, homeZ: z, mounted: false, out: false,
    };
  }
  return horses[id];
}

// The saddle goes over the edge of a place with its rider.
onCrossing((to) => { if (ridingState.horseId) horses[ridingState.horseId].world = to; });

/** Is this horse in the place the player is in? A record is made once and kept
 *  for every place. What draws a grazing horse and what offers one both ask this:
 *  Wildlife.tsx draws it only here, and findTarget's two "Ride the horse"
 *  loops (game/interaction/) offer it only here (horseOnOffer, below). The same residency test
 *  data/cast/presence.ts makes for Richard himself. */
export function horseIsHere(h: { world: string | null }, destination: string | null | undefined): boolean {
  return h.world === (destination ?? null);
}

/** Can the player, in `destination`, get on this horse — leaving aside how
 *  near it is? One that nobody is riding, no defender either, and that lives here. Both of
 *  findTarget's "Ride the horse" loops (game/interaction/) ask this and then measure. */
export function horseOnOffer(h: { id: string; mounted: boolean; world: string | null }, destination: string | null | undefined): boolean {
  return !h.mounted && horseIsHere(h, destination) && !riddenByAlly(h.id);
}

/** G27 · horses the player has caught and stabled. A stabled horse stops
 *  wandering the meadow, stands in its stall (stalls.ts) and becomes homestead
 *  property: it can be assigned to a defender, who then patrols mounted.
 *  Persisted with the save. */
export const stabledHorses = {
  /** horse mob ids that now belong to the homestead */
  ids: [] as string[],
  /** villagerId -> horseId, for defenders riding out on patrol */
  assigned: {} as Record<string, string>,
};

/** Can this horse be taken into the homestead's stable (performAction's
 *  dismount beside a built Stable, game/interaction/)? One of the homestead's own herd, and only
 *  once. A horse that lives at a destination is somebody's: Richard's steed
 *  stays his, whatever is built beside his lists — stabled, it would be
 *  saved as the homestead's and could be handed to a defender. (No ordinary
 *  play finishes a Stable at the Tourney Grounds today: no builders live
 *  there, and the hammer is not offered away from home. This keeps the steed
 *  his if that ever changes.) */
export function canStable(id: string): boolean {
  const h = horses[id];
  return !!h && h.world === null && h.from === null && !stabledHorses.ids.includes(id);
}

export function stableHorse(id: string) {
  if (!stabledHorses.ids.includes(id)) stabledHorses.ids.push(id);
}

/** which horse, if any, this defender rides */
export function mountOf(villagerId: string): string | null {
  return stabledHorses.assigned[villagerId] ?? null;
}

/** K54 · is this horse out with a defender? It is then drawn beneath them by
 *  Defenders.tsx, so the meadow instance must not also be standing about. */
export function riddenByAlly(horseId: string): boolean {
  for (const id in stabledHorses.assigned) {
    if (stabledHorses.assigned[id] === horseId) return true;
  }
  return false;
}

export const ridingState = {
  active: false,
  horseId: null as string | null,
  horseUrl: null as string | null,
  /** the way the horse goes, where that is not where its rider looks (a joust: tilt/lists.ts); null: it goes where they look */
  heading: null as number | null,
  /** how high the eyes are over the ground of whoever has been thrown out of the saddle and is not on their feet again (metres);
   *  null: nobody has */
  thrown: null as number | null,
};

/** The player gets on it. One they sat on until then stands where it was when they mounted it. */
export function mountHorse(id: string) {
  const h = horses[id], other = ridingState.horseId && horses[ridingState.horseId];
  if (!h || h.mounted) return;
  if (other) other.mounted = other.out = false;
  h.mounted = h.out = true;
  ridingState.active = true;
  ridingState.horseId = id;
  ridingState.horseUrl = h.url;
}

/** How high the player's eyes are over the ground: a rider's by the height of the saddle higher, and so over the ears of
 *  their horse. */
export const eyeHeight = (): number => ridingState.thrown ?? EYE_HEIGHT + (ridingState.active ? SADDLE_Y : 0);
/** whether the player sees with their own eyes whichever view they have chosen: from the saddle, and from where they were thrown */
export const seesFromWithin = (): boolean => ridingState.active || ridingState.thrown !== null;

/** how far from its rider's feet the horse is once they have got off: its flank clear of them (metres) */
const BESIDE = 1.2;

/** The player is out of the saddle, on their feet at (x, z) and looking along `yaw`. The horse stands at their right hand (one
 *  gets off on the left) and looks where they look, and that is its home from now on. */
export function dismountHorse(x: number, z: number, yaw: number) {
  const id = ridingState.horseId;
  ridingState.active = false;
  ridingState.horseId = null;
  ridingState.heading = null;
  const h = id ? horses[id] : null;
  if (h) {
    h.mounted = false;
    h.x = h.tx = h.homeX = x + Math.cos(yaw) * BESIDE;
    h.z = h.tz = h.homeZ = z - Math.sin(yaw) * BESIDE;
    h.yaw = figureTurn(yaw);
    h.pause = 4;
  }
}

/** CLN-04 · session start. The saddle is not part of a save, so a loaded or new
 *  game must not begin mounted on the last session's horse. In place (no key is
 *  deleted): Wildlife.tsx holds each horse's `horses[id]` object from a useMemo,
 *  and MountedHorse and the player's code (game/playerPhysics/locomotion.ts,
 *  game/interaction/, components/fps/publishPlayerState.ts, cameraRig.ts)
 *  only read `ridingState` fields. */
export function resetRiding(): void {
  ridingState.active = false;
  ridingState.horseId = null;
  ridingState.horseUrl = null;
  ridingState.heading = ridingState.thrown = null;
  for (const id in horses) horses[id].mounted = horses[id].out = false;
}

exposeDebug('__kkr', ridingState);
exposeDebug('__kkhorses', horses);
exposeDebug('__kkstable', stabledHorses);
// debug handle so a smoke test can get into the saddle without pointer lock
exposeDebug('__kkmount', mountHorse);
