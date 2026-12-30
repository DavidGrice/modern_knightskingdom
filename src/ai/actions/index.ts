// NPC_AI_SPEC.md §5.1 / PHASE_3_4_5_ACTUATION_AND_REASONER.md §5.6/§5.7/§5.8a —
// the real content registry. Reached via `AiRuntime.tsx`'s side-effect
// import (deliberately NOT imported by `Agent.ts` directly — that path
// broke the app with a real circular-import TDZ error, see `Reasoner.ts`'s
// `tickReasoner`/`registerActions` for the full story).
//
// `gather_resource`/`haul_to_deposit` (5.7, gather.ts/haul.ts) join the live
// registry as of 5.8a — safe now that `workSignal.ts` lets `tickVillagers`
// trust the AI's real presence instead of its own proximity heuristic
// (`villagerAtWork()`, `store/slices/villagerSlice.ts`), so the villager's own
// walk to the work (game/villagerRoutine.ts) and this Activity can coexist for the same villager
// without fighting over movement. `HaulToDeposit`'s real yield transfer is
// still gated off (`CARRYING_ENABLED` in haul.ts) until 5.8b.
//
// Wave 10 adds two: `tend_farmplot` (farm.ts — the farmer's own timer-based
// resource, which `gather_resource` was never shaped to handle) and
// `seek_deposit` (seekDeposit.ts — the AI-native escape from "sack full,
// nothing within haul's query radius", which until now was rescued only by
// accident, by the villager's own routine). Both are also added
// to the villager archetype's `intrinsic` list (config/archetypes.json) —
// `assembleCandidates` silently skips any registered action an archetype was
// never offered, so registering alone would have made both permanently inert.
//
// Wave 11 / phase 7 adds the first two `combat`-category actions this registry
// has ever held — `take_cover` (takeCover.ts) and `engage_threat`
// (engageThreat.ts). Both category values (`CATEGORY_WEIGHT.combat` 3.0,
// `CATEGORY_INTERRUPT_PRIORITY.combat` 8) have been defined in `Reasoner.ts`
// since phase 5 and used by nothing until now. `take_cover` is also added to
// the villager archetype's `intrinsic` list (config/archetypes.json) —
// `assembleCandidates` silently skips any registered action an archetype was
// never offered, so registering alone would have made it permanently inert.
// `engage_threat` is deliberately NOT added to `villager`: it is already listed
// for `guard`, and its own capability gate can never pass for a villager (see
// that file's header for the full population argument).
//
// Wave 11 / phase 8 adds `wander` (wander.ts) — the last of the three ids
// archetypes.json's own `_doc` has been calling aspirational since phase 1
// (`wander`/`socialize`/`idle`) to get a real Action, and the only registry
// entry here that needs NO archetypes.json edit to take effect: `wander` has
// been first in the villager list since that file was written. It carries its
// own capability gate instead (tier D / roster villager), for the reasons its
// header sets out — registering it is what makes §8's coarse stepping have
// something to step for an agent no renderer is mounting.
//
// Wave 21 adds `engage_threat_villager` (engageThreatVillager.ts) — a real,
// tuned, WEAKER combat action for the ordinary (non-defender) roster, fully
// separate from `engage_threat` above (which stays exactly as inert as the
// Wave 11 note above already describes). Also added to the villager
// archetype's `intrinsic` list (config/archetypes.json) for the same reason
// every other action here needs that: `assembleCandidates` silently skips a
// registered action its archetype was never offered.
//
// Wave 25 adds `follow_leader` (followLeader.ts) and `assist_leader`
// (assistLeader.ts) — the first real Actions the `companion` archetype's own
// intrinsic list has ever had registered for it (archetypes.json has listed
// both ids since phase 5; PHASE_STATUS.md's phase 7 note called them
// aspirational for the same reason `wander` once was — no follower entity
// existed for them to be about). Neither is added to any OTHER archetype's
// intrinsic list: `follow_leader` claims the `companion` category
// (CATEGORY_WEIGHT/CATEGORY_INTERRUPT_PRIORITY.companion, defined since
// phase 5, unused by any Action until now) outright, and `assist_leader`
// reuses `engage_threat`'s own combat shape behind its own distinct
// `is_companion` gate — see that file's header for why it is not simply
// `engage_threat_villager` under a new name.
//
// Wave 53 (E1) adds `roam` (roam.ts) — a brand NEW Action for the `ambient`
// archetype's new wildlife population, NOT a reuse of `wander` (verified
// live that `wander`'s own two gates — tier D only, real roster job only —
// can never pass for a rendered, non-roster wildlife agent; see roam.ts's
// own header for the full argument). `archetypes.json`'s `ambient` entry
// drops `wander` from its intrinsic list in this same wave for exactly that
// reason — it could never win there anyway.
import { registerActions, type Action } from '../core/Reasoner';
import { FLEE_TO_SAFETY } from './flee';
import { SLEEP } from './sleep';
import { GATHER_RESOURCE } from './gather';
import { HAUL_TO_DEPOSIT } from './haul';
import { SEEK_DEPOSIT } from './seekDeposit';
import { TEND_FARMPLOT } from './farm';
import { IDLE_FIDGET } from './ambient';
import { NOTICE_PLAYER } from './notice';
import { TAKE_COVER } from './takeCover';
import { TAKE_SHELTER } from './takeShelter';
import { EAT_SUPPER } from './eatSupper';
import { GO_TO_FEAST } from './goToFeast';
import { GO_TO_TAVERN } from './goToTavern';
import { ENGAGE_THREAT } from './engageThreat';
import { ENGAGE_THREAT_VILLAGER } from './engageThreatVillager';
import { WANDER } from './wander';
import { FOLLOW_LEADER } from './followLeader';
import { ASSIST_LEADER } from './assistLeader';
import { ROAM } from './roam';
import { exposeDebug } from '@/lib/debugHooks';

/** (Each has to stand in some archetype's `intrinsic` list as well: actions.test.ts.) */
export const ACTIONS: Action[] = [
  FLEE_TO_SAFETY, SLEEP, GATHER_RESOURCE, HAUL_TO_DEPOSIT, SEEK_DEPOSIT, TEND_FARMPLOT,
  IDLE_FIDGET, NOTICE_PLAYER, TAKE_COVER, ENGAGE_THREAT, ENGAGE_THREAT_VILLAGER, WANDER,
  FOLLOW_LEADER, ASSIST_LEADER, ROAM, TAKE_SHELTER, EAT_SUPPER, GO_TO_TAVERN, GO_TO_FEAST,
];
registerActions(ACTIONS);

exposeDebug('__kkactions', {
  FLEE_TO_SAFETY, SLEEP, GATHER_RESOURCE, HAUL_TO_DEPOSIT, SEEK_DEPOSIT, TEND_FARMPLOT,
  IDLE_FIDGET, NOTICE_PLAYER, TAKE_COVER, ENGAGE_THREAT, ENGAGE_THREAT_VILLAGER, WANDER,
  FOLLOW_LEADER, ASSIST_LEADER, ROAM, TAKE_SHELTER, EAT_SUPPER, GO_TO_TAVERN, GO_TO_FEAST,
});
