// G-14b · Cedric the Bull marched into Richard's jail (Challenge VI): the original's fourth scene, which it plays without a
// word, with two figures of its own — Cedric, empty hands held up before him, and two studs behind him Princess Storm, her
// sword drawn. Here they come along a short path from out of the way to the door of the jail the player has raised: he goes
// in and turns to his bars, the door swings shut on him, and she stands guard before it.
//
// Scripted, no AI, as Challenge IV's column (campaignSiege.ts): where each is, is worked out from the seconds marched
// (marchAt), in the jail's own frame — it may stand anywhere on its site, turned any way — so the march is one number, and
// the step that waits on it (data/campaign.ts's `jailed`) reads it done. The number goes up with the game's own frames
// (combat/CampaignMarch.tsx, none while paused), and holds while the player stands in their way or has gone off; a player who
// leaves the ground finds it begun again when he is back, and once the door is shut it stays so. A leaf: no store import.
import type { PlacedBuilding } from './types';
import { exposeDebug } from '@/lib/debugHooks';

/** the march's state: the ground and the jail it is at (its id and place: moved or taken down, it begins again), the
 *  seconds marched (Infinity once over), whether it is held now, and whether the door is shut on him */
export const marchState = { ground: null as string | null, jail: null as string | null, key: '', t: 0, held: false, shut: false };
const MARCH_GONE = { ...marchState };

/** forgotten, all of it: no march there, or a session's start (store/sessionReset.ts) — a door left shut on the last
 *  session's Cedric passed the next one's step at once */
export function clearMarch(): void {
  Object.assign(marchState, MARCH_GONE);
}

/** their walk, m/s, and how far behind him she comes */
const WALK = 1.3;
const BEHIND = 1.2;
/** seconds the door takes to swing, and Cedric to turn round inside */
const SWING = 1.2;
const TURN = 0.7;

type P = { x: number; z: number };
/** their ways, in the jail's frame (metres; its door in its +z face, 1.2 m out): from one side of the open ground before it
 *  to the door; he goes on in, she to stand beside the door, clear of its swing */
const HIS: readonly P[] = [{ x: 7, z: 13 }, { x: 0, z: 5 }, { x: 0, z: 0 }];
const HERS: readonly P[] = [{ x: 7, z: 13 }, { x: 0, z: 5 }, { x: 0, z: 4 }, { x: 2.3, z: 2.4 }];

/** how far from the jail they come into sight */
export const MARCH_FROM = Math.hypot(HIS[0].x, HIS[0].z);

const lengthOf = (way: readonly P[]) => way.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - way[i].x, p.z - way[i].z), 0);
const HIS_WAY = lengthOf(HIS);
/** when he is in, when the door begins to shut, and when it has */
const IN = HIS_WAY / WALK;
const SHUTS = IN + TURN;
export const MARCH_SECONDS = SHUTS + SWING;

/** where `walked` metres along a way is, which way it goes there, and whether it ends there */
function along(way: readonly P[], walked: number): P & { dx: number; dz: number; end: boolean } {
  let left = walked;
  for (let i = 1; ; i++) {
    const a = way[i - 1], b = way[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
    if (left < len) return { x: a.x + dx * left, z: a.z + dz * left, dx, dz, end: false };
    if (i === way.length - 1) return { x: b.x, z: b.z, dx, dz, end: true };
    left -= len;
  }
}

/** a figure of the march: where it is (world metres), the way it faces (a figure's own turn: its face is +z), and whether
 *  it walks */
export interface Marcher { x: number; z: number; yaw: number; walking: boolean }

/** the jail's own turn and size, and a spot of its frame in the world */
const turnOf = (jail: PlacedBuilding) => jail.yaw ?? (jail.rot * Math.PI) / 2;
function inWorld(jail: PlacedBuilding, p: P): P {
  const yaw = turnOf(jail), s = jail.scale ?? 1;
  const cos = Math.cos(yaw) * s, sin = Math.sin(yaw) * s;
  return { x: jail.x + p.x * cos + p.z * sin, z: jail.z - p.x * sin + p.z * cos };
}

/** a good place to see them come from: beside the open ground before the door, and out of their way */
const ASIDE: P = { x: -5, z: 5 };
export const asideOf = (jail: PlacedBuilding): P => inWorld(jail, ASIDE);

/** Where both are `t` seconds into the march to a jail, and how far open its door stands (0 shut, 1 open). */
export function marchAt(jail: PlacedBuilding, t: number): { cedric: Marcher; storm: Marcher; door: number } {
  const turn = turnOf(jail);
  const his = along(HIS, WALK * t);
  const hers = along(HERS, WALK * t - BEHIND);
  // in, he turns about to face out of the door; she, at her post, faces out from it
  const about = his.end ? Math.PI * (1 - Math.min(1, (t - IN) / TURN)) : Math.atan2(his.dx, his.dz);
  return {
    cedric: { ...inWorld(jail, his), yaw: turn + about, walking: !his.end },
    storm: { ...inWorld(jail, hers), yaw: turn + (hers.end ? 0 : Math.atan2(hers.dx, hers.dz)), walking: !hers.end },
    door: t < SHUTS ? Math.min(1, t / SWING) : Math.max(0, 1 - (t - SHUTS) / SWING),
  };
}

/** the player nearer than this ahead of either of them, or within it of where Cedric is to stand, and they wait for him to
 *  step aside; farther off from the jail than AWAY, and they wait for him to come back */
const IN_THE_WAY = 1.1;
const AWAY = 45;

/** whether the player holds the march up at `t`: in the way of either, or gone off */
function holdsUp(jail: PlacedBuilding, t: number, player: P): boolean {
  if (Math.hypot(player.x - jail.x, player.z - jail.z) > AWAY) return true;
  const { cedric, storm } = marchAt(jail, t);
  const stopped = [cedric, storm].some((m) => m.walking
    && Math.hypot(player.x - (m.x + Math.sin(m.yaw) * 0.6), player.z - (m.z + Math.cos(m.yaw) * 0.6)) < IN_THE_WAY);
  // nor is the door shut on a player who stands in the cell with him
  return stopped || (t >= IN && t < SHUTS && Math.hypot(player.x - jail.x, player.z - jail.z) < IN_THE_WAY);
}

/** One frame of the march, `dt` seconds on, as game/campaign.ts's campaignMarch has it at the ground (null: none there);
 *  `held`: a Trial under way holds the story. `cue` is told as the door opens, as they set off and as it shuts. */
export function stepMarch(
  ground: string | null, march: { jail: PlacedBuilding; shut: boolean } | null, player: P, held: boolean, dt: number,
  cue: (what: 'open' | 'storm' | 'shut', at: P) => void,
): void {
  if (!march) {
    if (marchState.ground !== null) clearMarch();
    return;
  }
  const { jail } = march;
  const key = `${jail.id} ${jail.x} ${jail.z} ${turnOf(jail)}`;
  if (marchState.ground !== ground || marchState.key !== key) Object.assign(marchState, MARCH_GONE, { ground, jail: jail.id, key });
  if (march.shut) {
    Object.assign(marchState, { t: Infinity, held: false, shut: true });
    return;
  }
  marchState.held = held || holdsUp(jail, marchState.t, player);
  if (marchState.held || marchState.shut) return;
  const was = marchState.t;
  marchState.t += dt;
  if (was === 0) {
    cue('open', jail);
    cue('storm', marchAt(jail, 0).storm);
  }
  if (was < SHUTS && marchState.t >= SHUTS) cue('shut', jail);
  marchState.shut = marchState.t >= MARCH_SECONDS;
}

/** how far open the door of a jail stands (JailModel.tsx): shut, but for the one the march is at */
export function jailDoor(jail: PlacedBuilding): number {
  return marchState.jail === jail.id ? marchAt(jail, marchState.t).door : 0;
}

// test hook (window.__kkmarch): the march as it stands
exposeDebug('__kkmarch', marchState);
