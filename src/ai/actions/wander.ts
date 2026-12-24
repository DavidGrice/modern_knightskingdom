// `wander`: the stroll of a villager nobody draws.
//
// A villager whose figure is on show strolls about by themselves (game/villagerRoutine.ts). When the player goes to
// another world the figure goes, and this keeps the villager moving meanwhile: it gives stepUnrenderedAgents
// (core/Locomotion.ts) something to step them along.
//
// It is for them alone, which is what `no_renderer` sees to. An intent takes a figure's frame before its own routine is
// asked (Villagers.tsx), and this wins whenever nothing else scores: always, for a builder, who has no work among the
// Actions. A newcomer would stop on the road in, and no builder would get to a site.
import { strollPoint } from '@/game/data/villagers';
import { getNavGridOrNull } from '@/game/navgrid';
import { useGameStore } from '@/game/store/gameStore';
import { inWorld } from '@/game/types';
import { AMBIENT } from '../config';
import type { Agent } from '../core/Agent';
import type { Action } from '../core/Reasoner';
import { BOOL_CURVE, NOT_THREATENED_CURVE } from '../core/curves';
import { WalkToPointActivity, type Walk } from './walkLoop';

/** Where this villager strolls to next (data/villagers.ts's strollPoint, where the walk has a way to), or null with
 *  nowhere to go. Always round their home spot, never round where they stand: nobody would notice an unseen villager
 *  drift off, step by step, in the length of a dungeon visit. */
function chooseWanderPoint(agent: Agent): { x: number; z: number } | null {
  const gs = useGameStore.getState();
  const villager = gs.villagers.find((v) => v.id === agent.id);
  // (in the world the player is in, their figure strolls by itself: tiers follow a journey up to a quarter second late)
  if (!villager || inWorld(villager, gs.destination)) return null;
  // no grid means no walkability opinion: the candidate point is accepted unchecked
  const grid = getNavGridOrNull(agent.region);
  for (let i = 0; i < AMBIENT.wander.samples; i++) {
    const to = strollPoint(villager, gs.claimedWorlds);
    if (!grid || grid.isWalkable(to.x, to.z)) return to;
  }
  // every one of them on blocked ground: the walk fails at once and the cooldown holds them still, rather than have
  // them coarse-stepped into a wall for `giveUpSec`
  return null;
}

/** The stroll itself is walkLoop.ts's shared loop (CLN-15): the point comes
 *  from the wander ring above, the patience from ambient.json's `wander`. */
const STROLL: Walk = { pick: chooseWanderPoint, config: AMBIENT.wander };

export const WANDER: Action = {
  id: 'wander',
  category: 'ambient',
  weight: 0.3, // CATEGORY_WEIGHT.ambient
  interruptPriority: 0, // CATEGORY_INTERRUPT_PRIORITY.ambient — anything preempts it
  minDuration: 1,
  // The pause between strolls, and the reason this reads as ambient life
  // rather than as pacing: a completed wander goes on cooldown, during which
  // `idle_fidget` (ambient too, cooldown 8) is the only thing left that can
  // win. The loop that falls out — walk somewhere, stand and fidget, walk
  // somewhere else — is the cascade's own `pause = 5 + random*9` behaviour
  // reached by composing two existing actions instead of by adding a timer.
  cooldown: AMBIENT.wander.pauseSec,
  considerations: [
    {
      // §8's tier D, read off the steering mode rather than `tier` itself:
      // `steering` is the field that decides whether anything actuates this
      // intent at all (Locomotion's `stepUnrenderedAgents` sweeps exactly
      // `'teleport'`), so gating on the tier letter would be a second copy of
      // that mapping to keep in agreement with lod.json by hand.
      name: 'no_renderer',
      input: (agent) => (agent.steering === 'teleport' ? 1 : 0),
      curve: BOOL_CURVE,
    },
    {
      // Still meaningful with the sensors off (§8): tier D skips perception
      // but not decay or derivation, so a villager who was looking at a raider
      // when the player left keeps still for the few seconds it takes their
      // threat to fall, rather than ambling off the instant they stop seeing.
      name: 'not_threatened',
      input: (agent) => 1 - agent.bb.threatLevel,
      curve: NOT_THREATENED_CURVE,
    },
  ],
  createActivity: () => new WalkToPointActivity(STROLL),
};
