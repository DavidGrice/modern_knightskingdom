// CLN-13 · what the Enemy component hands its frame (step.ts): the enemy, and the component's own refs, state and
// setters — and what the frame does with them wherever it is done deciding: the figure stood where the enemy is (on
// the ground under it, as a rule) and turned the way it faces, and a clip asked for — G-10: and played again on each
// swing begun.
import type { Group, Vector3 } from 'three';
import type { EnemyData } from '@/game/combat';
import type { RigJoint, RiggedMinifig } from '@/lib/minifigRig';
import { destinationGroundY, homeGroundY } from '@/game/ground';
import { figureTurn } from '@/game/facing';
import { NOSE } from '@/lib/horses';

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

/** the ground under the enemy: home's own height field, or the destination's real terrain (see the frame's last lines
 *  in step.ts for both) */
export function groundUnder(f: EnemyFrame): number {
  const m = f.data.mob;
  return f.enemyAtHome ? homeGroundY(m.x, m.z) : destinationGroundY(m.x, m.z);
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
