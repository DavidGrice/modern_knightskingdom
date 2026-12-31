// CLN-13 · what the Enemy component hands its frame (step.ts): the enemy, and the component's own refs, state and
// setters — and what the frame does with them wherever it is done deciding: the figure stood where the enemy is (on
// the ground under it, as a rule) and turned the way it faces, and a clip asked for — G-10: and played again on each
// swing begun.
import type { Group, Vector3 } from 'three';
import type { EnemyData } from '@/game/combat';
import type { RigJoint, RiggedMinifig } from '@/lib/minifigRig';
import { crewSpot, type EngineAtWork } from '@/game/engines';
import { figureTurn } from '@/game/facing';
import { footing, heldFor, notHeld, stopAtEdge, stopAtSolids, tellHeld, type Held } from '@/game/walking';
import { GUARD } from '@/game/data/posts';
import { NOSE } from '@/lib/horses';
import type { KeepPiece } from './targeting';

/** an enemy's own state, moved in place by its frame */
export type Mob = EnemyData['mob'];

/** an enemy's current route: waypoints, which one it is heading for, when to work it out again, and where its mark
 *  stood when it last did — and (wave 69, `siege`) whether it was then shut out of the keep his mark is in, so the route
 *  is to a piece of it to batter (targeting.ts's siegeWay) */
export interface Route {
  pts: { x: number; z: number }[]; i: number; t: number; tx: number; tz: number; siege?: boolean;
  /** G-06 · when the route was last worked out (makePathStep, a raider at home): his mark shut off from him with no
   *  piece to batter through to it either — the grid's word at that moment, which a thief gives up his store on
   *  (step.ts), never a later reading held against a route worked out before the grid changed */
  noWay?: boolean;
  /** what he has had in his way, and for how long he goes on battering that (seconds: turnsOnIt) */
  held?: Held;
  batters?: number;
  /** the piece he last struck at, to batter it */
  struck?: KeepPiece;
  /** where one who flees makes for, once something stands in his way (movement.ts's flee) */
  out?: { x: number; z: number };
  /** how far before him his horse's neck reaches (metres), a rider's: by so much further off he batters a wall */
  ahead?: number;
}

/** the route of an enemy who has not worked one out yet */
export const newRoute = (data: EnemyData): Route => ({ pts: [], i: 0, t: 0, tx: 0, tz: 0, ahead: data.mountAsset ? NOSE : 0 });

/** G-10 · a swing as his figure is cued with it: its count, and whether its blow waits for the clip's release (a shot
 *  drawn: the clip from its first frame) or landed at once (the clip from its hit) */
export interface EnemyCue { n: number; held: boolean }

/** What the Enemy component hands its frame: the enemy, and the component's own refs, state and setters. */
export interface EnemyFrame {
  data: EnemyData;
  group: { current: Group | null };
  rigRef: { current: RiggedMinifig | null };
  /** how each part of him flies as he falls apart */
  scatter: { current: Map<RigJoint, Vector3> | null };
  path: { current: Route };
  clip: string;
  setClip: (clip: string) => void;
  /** G-10 · the last swing his figure was cued with (mob.swings), and whether its blow waits for the clip's release */
  cue: EnemyCue;
  setCue: (cue: EnemyCue) => void;
  pace: { current: { x: number; z: number; v: number } };
  setRidePace: (pace: number) => void;
  remove: (id: number) => void;
  /** this enemy's own home-ness (its world is home), not the player's — see its note in Enemies.tsx's Enemy */
  enemyAtHome: boolean;
  speed: number;
}

/** the height of his feet after another `dt` seconds where he is now: on the ground, or on what lies on it (walking.ts) */
export const feetOn = (f: EnemyFrame, dt: number): number => footing(f.data.world ?? null, f.data.mob, dt);

/** how much room an enemy takes up on the ground (metres): half a metre to every side */
export const ROOM = 0.5;
/** up against something for this long he stands still, and does not walk on the spot (seconds) */
const STANDS_STILL = 0.2;

/** After all that moved him this frame, and since he was last drawn (a step of his own, a shove from his pack, a blow that
 *  threw him back): what is solid stops him on the way from there, and up on a wall so does its edge. But a band's crossbowman
 *  stands on his post (he is spawned on it), whatever moved him: knocked off it, he hung in the air over the bailey.
 *  `isShoved`: one of his own is in his way, who waits his turn there and is not held up. Nor is one who lies on the ground. */
export function holdBack({ data, group, path }: EnemyFrame, dt: number, isShoved = false): void {
  if (data.engine && isAtHisEngine(data.mob, data.engine)) return;
  const m = data.mob, isGoing = m.state === 'chase' && !isShoved && !m.knock, world = data.world ?? null, last = group.current!.position, from = m.standY === undefined ? { x: m.x, z: m.z } : last;
  if (m.postSocket) {
    m.x = m.homeX;
    m.z = m.homeZ;
  } else if (m.elevated) stopAtEdge(world, m, from, m.postY ?? 0, GUARD.r);
  else {
    const route = path.current, held = route.held ??= notHeld();
    if (m.state === 'attack') asIfJustCome(held); // (he has got to where he wanted)
    if (tellHeld(held, m, stopAtSolids(world, m, from, ROOM), isGoing, dt)) route.batters = 0;
  }
}
/** Whether somebody is where the crew of his engine stands: close by it, and round it as it turns, where it does not stop him. */
const isAtHisEngine = (m: Mob, engine: EngineAtWork): boolean => {
  const post = crewSpot(engine);
  return !!post && Math.hypot(post.x - m.x, post.z - m.z) < ROOM;
};
const asIfJustCome = (held: Held) => Object.assign(held, { now: 0, here: 0, met: 0 });

/** whether he has come up against something and gets no farther */
export const isHeld = ({ path }: EnemyFrame): boolean => (path.current.held?.now ?? 0) > STANDS_STILL;

/** Whatever way he had, a raider whom something keeps from it for so long turns on that, for so long at a time (seconds). */
const HELD_UP = 2, BATTERS = 6;
/** Whether he does now, as long as he is there and `stands` says that it does: one who came for the homestead, or for a plot
 *  the player has claimed. There is always something a way does not know of, and nobody is to stand before a fence for good,
 *  and the raid with them. */
export function turnsOnIt({ data: { raid, mob }, path: { current: route }, enemyAtHome }: EnemyFrame, dt: number, stands: (piece: KeepPiece) => boolean): boolean {
  // (with nothing there that he could strike, his time runs out before he tries again: step.ts's thief then leaves)
  if ((mob.plot || (raid && enemyAtHome)) && route.held && heldFor(route.held) > HELD_UP && (!route.batters || route.struck)) {
    route.batters = BATTERS;
    asIfJustCome(route.held);
  } else if (route.batters && route.struck && !stands(route.struck)) {
    // he is through: he finds his way anew, and does not take on what stands beside it
    route.batters = route.t = 0;
  } else route.batters = Math.max(0, (route.batters ?? 0) - dt);
  if (!route.batters) route.struck = undefined;
  return route.batters > 0;
}

/** the figure stood where the enemy is, at height `y`, and turned the way it faces — G-15b: and that height kept on him
 *  (`standY`), for what stands him where he is drawn: his hit volumes, his health bar, the aim readout */
export function stand(g: Group, m: Mob, y: number): void {
  g.position.set(m.x, y, m.z);
  g.rotation.y = figureTurn(m.yaw);
  m.standY = y;
}

/** a clip, asked for only when it is not the one already playing — and (G-10) a swing begun since the last frame cued */
export function play(f: EnemyFrame, clip: string): void {
  if (f.clip !== clip) f.setClip(clip);
  const n = f.data.mob.swings ?? 0;
  if (f.cue.n !== n) f.setCue({ n, held: !!f.data.mob.draw });
}
