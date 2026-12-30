// Whom a defender fights: the order he is on says how he chooses (game/defenders.ts), and whom the player has marked comes
// before that (game/markedFoes.ts). Where he goes and how he fights is Defenders.tsx's.
import type { EnemyData } from './combat';
import type { DefenderOrder } from './defenders';
import { stillStands } from './combat/knockdown';
import { anyMarks, markedFoe } from './markedFoes';
import { RALLY_HOLD, rallyFoe } from './rally';

interface Spot { x: number; z: number }

/** how far from himself a defender on his rounds spots a foe (metres) */
export const ENGAGE_RADIUS = 22;
/** ...and one who scouts (how far off he calls them out, his wit adds to: Defenders.tsx) */
export const SCOUT_EYES = 30;
/** ...and how far he goes for one whom the player has marked */
export const MARK_REACH = 40;

export interface Watch {
  order: DefenderOrder;
  /** the point he holds, on the order to rally, once it is planted */
  rally: Spot | null;
  me: Spot;
  player: Spot;
  /** how far his weapon reaches */
  range: number;
  /** he has a post up on a tower or a wall and no other order: whether he is on it this moment or has come down from it, or he
   *  would change his mind with every step */
  posted: boolean;
  /** he shoots, and holds his post for that: a blade goes down from it */
  bow: boolean;
  /** so much farther he sees than others (metres), for the Lion in the great hall (mosaic/gifts.ts's guardEyesPlus) */
  farther?: number;
}

const farFrom = ({ x, z }: Spot) => ({ mob }: EnemyData): number => Math.hypot(mob.x - x, mob.z - z);

/** the one nearest to `spot`, and nearer than `within` */
function nearestFoe(foes: readonly EnemyData[], spot: Spot, within = Infinity): EnemyData | null {
  const far = farFrom(spot);
  let best: EnemyData | null = null, bestFar = within;
  for (const foe of foes) {
    const d = stillStands(foe) ? far(foe) : Infinity;
    if (d < bestFar) [best, bestFar] = [foe, d];
  }
  return best;
}

/** Whom of `foes` he fights; null: nobody. */
export function defenderFoe(foes: readonly EnemyData[], { order, rally, me, player, range, posted, bow, farther = 0 }: Watch): EnemyData | null {
  /** one the player has marked, the nearest to `spot` */
  const marked = (spot: Spot, reach: number) => (anyMarks() ? markedFoe(foes.filter(stillStands), farFrom(spot), reach) : null);
  // Rally: whoever comes within reach of the point he holds, the nearest to it first
  if (rally) return marked(rally, RALLY_HOLD + range) ?? rallyFoe(rally, foes.filter(stillStands), (e) => e.mob, range);
  // Attack: from any distance, and with nobody marked the threat nearest the PLAYER
  if (order === 'attack') return marked(me, Infinity) ?? nearestFoe(foes, player);
  // Follow watches the player's back; Scout sees farther; Patrol spots foes from wherever his rounds have him. For a mark he
  // goes some way, but with a post to hold he takes only whom he would fight anyway
  return marked(me, !posted ? MARK_REACH : bow ? range : ENGAGE_RADIUS + farther)
    ?? nearestFoe(foes, order === 'follow' ? player : me, (order === 'scout' ? SCOUT_EYES : ENGAGE_RADIUS) + farther);
}
