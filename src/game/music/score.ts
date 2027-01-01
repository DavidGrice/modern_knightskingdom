// Which piece of music goes with where the player is and what goes on there. Only the rules: components/world/Music.tsx looks
// round and asks them, lib/music.ts plays.
import type { PieceId } from '../data/music';
import type { EnemyKind } from '../data/enemies';
import { CEDRIC_WORLD } from '../data/world';

export interface Moment {
  /** the place one is in; null at home and in the open country */
  destination: string | null;
  /** in the open country, which is told as home is (realm/about.ts) */
  outInTheCountry: boolean;
  /** the kind of building whose room one is in (data/interiors.ts) */
  room: string | null;
  /** one is under the ground: in the mine, in a barrow */
  under: boolean;
  night: boolean;
  /** the people at home are called to a feast, or a settlement holds its tournament, and one is there */
  feast: boolean;
  fight: boolean;
}

/** where it is merry, by day and by night: the Tourney Grounds and the Lantern Harbor */
const MERRY: ReadonlySet<string> = new Set(['template-02', 'lantern-harbor']);
/** where the crown is at home: the King's Approach and the Queen's Gardens */
const ROYAL: ReadonlySet<string> = new Set(['template-01', 'queens-gardens']);
/** where nobody feels at ease */
const DARK: ReadonlySet<string> = new Set(['dungeon', 'arena', 'barrow-moor', 'ember-isle', CEDRIC_WORLD]);
/** the rooms with music of their own. In every other room one hears what is played outside. */
const ROOMS: Readonly<Record<string, PieceId>> = { keep: 'hall', tavern: 'feast' };

/** `settled`: whether the player has a settlement at a place, which is home as well then. */
export function pieceFor(now: Moment, settled: (world: string) => boolean): PieceId {
  const { destination } = now;
  if (now.fight) return 'battle';
  if (now.room && ROOMS[now.room]) return ROOMS[now.room];
  if (now.feast) return 'feast';
  if (now.under || (destination && DARK.has(destination))) return 'dark';
  if (destination && MERRY.has(destination)) return 'feast';
  if (now.night) return 'night';
  if (destination && ROYAL.has(destination)) return 'hall';
  return destination ? (settled(destination) ? 'home' : 'road') : now.outInTheCountry ? 'road' : 'home';
}

/** Somebody who may be fighting. */
export interface Foe {
  kind: EnemyKind;
  hp: number;
  mob: { x: number; z: number; state: string; fleeing?: boolean; knock?: { lies?: number } };
}
/** so many who come for the player's side make a fight, so near to the player (metres), and one of these by himself */
const MANY = 3, NEAR = 45;
const LEADERS: ReadonlySet<EnemyKind> = new Set(['cedric', 'gilbert', 'captain']);
const COMES_ON: ReadonlySet<string> = new Set(['chase', 'attack', 'climbing']);

/** Whether those about the player make a fight of it. One robber on the road does not, nor two; but in a raid or a siege
 *  (`begun`) whoever is left does. */
export function isFight(foes: readonly Foe[], at: { x: number; z: number }, begun: boolean): boolean {
  let many = 0;
  for (const { kind, hp, mob } of foes) {
    if (hp <= 0 || mob.fleeing || mob.knock?.lies || !COMES_ON.has(mob.state) || Math.hypot(mob.x - at.x, mob.z - at.z) > NEAR) continue;
    if (begun || LEADERS.has(kind) || ++many >= MANY) return true;
  }
  return false;
}
