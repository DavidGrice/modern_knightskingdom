// Whom the player has marked (game/markedFoes.ts), their people know of: where each one is, for as long as the mark lasts and with
// nobody having to see them. It stands beside sight and hearing, and says no more than these do: what somebody makes of it
// (to fight, to take cover, to go on with their work since it is far off) is theirs, as with anything else they believe.
// They are told and see nothing by it: neither do they call somebody out for it, nor remember it as something they saw.
import { foesIn } from '@/game/combat';
import { stillStands } from '@/game/combat/knockdown';
import { anyMarks, pointedOut } from '@/game/markedFoes';
import { PERCEPTION } from '../config';
import type { Agent } from '../core/Agent';
import { enemyBeliefId, ensureBelief } from './Belief';

/** One look of an agent's round, for what is marked near them. (The beasts take no notice.) Of whoever is up on a wall they
 *  hear nothing: that is for bows and engines, and nobody's here reaches so high. */
export function updateMarked(agent: Agent, now: number): void {
  if (!anyMarks() || agent.archetype === 'ambient') return;
  for (const foe of foesIn(agent.region)) {
    const { id, mob } = foe;
    if (!stillStands(foe) || mob.elevated || !pointedOut(id)) continue;
    if (Math.hypot(mob.x - agent.position.x, mob.z - agent.position.z) > PERCEPTION.marks.range) continue;
    const about = enemyBeliefId(id), news = !agent.bb.beliefs.has(about), belief = ensureBelief(agent.bb, about, now);
    if (news) belief.firstSeenAt = Infinity;
    if (!belief.isVisibleNow) belief.lastSeenAt = now; // (or whoever is out of sight again would stay in it)
    belief.confidence = 1;
    belief.lastKnownPosition.set(mob.x, 0, mob.z);
  }
}
