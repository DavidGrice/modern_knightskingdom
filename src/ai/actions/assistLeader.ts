// Wave 25 — assist_leader: Tam, the companion squire's own answer to a
// believed hostile. It runs engage_threat's own approach/face/swing state
// machine (shared since CLN-15: src/ai/actions/meleeEngage.ts) — a
// companion is not an ordinary roster villager, so this reuses that file's
// original combat SHAPE (category 'combat', weight 3.0, interruptPriority 8
// — not the 'companion' category follow_leader claims, so this can actually
// preempt a follow in progress instead of tying with it) rather than
// engage_threat_villager's weaker one, while keeping its own fully separate
// gate/damage/config exactly like that file kept its own separate from
// engage_threat's:
//
//   - Gate is `agent.archetype === 'companion'` — NOT `bb.job === 'defender'`
//     (Tam is never a roster villager; his `bb.job` live-reads to `null`
//     every think tick, same as any agent with no matching Villager record —
//     see Blackboard.ts's own comment) and NOT engage_threat_villager's
//     courage/proximity/tier gates (see below for why those don't apply).
//   - Damage is a new `companionStrike()` (game/companion.ts) — a
//     constant of Tam's own, not `defenderStrike()`/`villagerStrike()`, and what
//     the weapon he was given does with it (crafting/allies.ts).
//   - Wave 54 (E2) update: a kill now grants `gainCompanionXp(15)` — the
//     exact hook this comment used to say didn't exist yet (since CLN-12 it
//     is the 'companion' cause of combat/kill.ts's resolveEnemyKill, which
//     `strike()` below calls). Still deliberately NOT `gainDefenderXp()`: Tam's
//     leveling record is `st.companion` (types.ts's `CompanionState`), not a
//     `Villager`, so it needs its own store action rather than reusing that
//     one's `st.villagers.map(...)` targeting.
//   - No `hasLineOfSight()` check. Checked, not assumed: neither
//     engage_threat nor engage_threat_villager — this action's own two
//     stated models — call it at all; LOS in this codebase gates RANGED
//     attacks only (game/enemyAi's ranged mobs, Defenders.tsx's bow loadout,
//     combat.ts's bolts, perception's VisionSensor). assist_leader is melee
//     (reach 1.8m, identical to both models), so there is nothing at that
//     range for LOS to gate. If a later wave gives Tam a ranged option, that
//     is precisely where it must be threaded in — mirroring Defenders.tsx's
//     own bow-only conditional.
//   - No courage gate, no capableTierMax gate: both exist on
//     engage_threat_villager specifically to stop a whole ROSTER of flat,
//     unleveled villagers from mass-dogpiling into fights their stats can't
//     scale with as raidStrength() climbs. There is exactly one companion,
//     ever (falcon.ts's own "one always-on companion, not a fleet"
//     precedent) — that risk cannot occur for a single dedicated entity, so
//     omitting these is a reasoned call, not an oversight.
import { companionStrike, registerCompanionCombat } from '@/game/companion';
import { weaponOf, wielded, type Wielded } from '@/game/crafting/allies';
import { TAM } from '@/game/crafting/pieces';
import { foesIn, type EnemyData } from '@/game/combat';
import { attackClip, loadoutArms } from '@/game/combat/fightClips';
import { stillStands } from '@/game/combat/knockdown';
import { anyMarks, markedFoe } from '@/game/markedFoes';
import { useGameStore } from '@/game/store/gameStore';
import { playerState } from '@/game/playerState';
import { COMBAT } from '../config';
import type { Agent } from '../core/Agent';
import type { Belief } from '../core/Blackboard';
import type { Action } from '../core/Reasoner';
import { enemyBeliefId, mobIdOf, nearestNoticedHostile } from '../perception/Belief';
import { BOOL_CURVE, type Curve } from '../core/curves';
import { MeleeEngageActivity, type MeleeFighter } from './meleeEngage';

const { leashDistance, markLeashDistance } = COMBAT.engageCompanion;
const fromPlayer = ({ x, z }: { x: number; z: number }) => Math.hypot(playerState.x - x, playerState.z - z);

/** (no blade reaches somebody up on a wall: that is for bows and engines) */
const inTheFight = (e: EnemyData): boolean => stillStands(e) && !e.mob.elevated;
const within = (leash: number, { lastKnownPosition }: Belief): boolean => fromPlayer(lastKnownPosition) <= leash;

/** the foe whom the player has marked for him to fight, by what he knows of them (perception/MarkSense.ts) */
function markedFor(agent: Agent): Belief | null {
  if (!anyMarks()) return null;
  const known = foesIn(agent.region).filter(inTheFight).flatMap(({ id }) => {
    const at = agent.bb.beliefs.get(enemyBeliefId(id));
    return at && within(markLeashDistance, at) ? [{ id, at }] : [];
  });
  const { x, z } = agent.position;
  return markedFoe(known, ({ at }) => Math.hypot(at.lastKnownPosition.x - x, at.lastKnownPosition.z - z))?.at ?? null;
}
/** Whom he fights: whoever is marked, or else the nearest he has noticed, or a noise. Nobody farther from the player than he goes,
 *  for then he would be turned back on the way, and set out again, and be turned back. */
function tamsFoe(agent: Agent): Belief | null {
  const { x, z } = agent.position;
  return markedFor(agent) ?? nearestNoticedHostile(agent.bb, x, z, (at) => {
    const id = mobIdOf(at.entityId);
    return within(leashDistance, at) && (id === null || foesIn(agent.region).some((foe) => foe.id === id && inTheFight(foe)));
  });
}
const tamsLeash = (agent: Agent): number => (markedFor(agent) ? markLeashDistance : leashDistance);

/** what the weapon that he was given does in his hands (crafting/allies.ts) */
function tamsArms(): Wielded | null {
  const { pieces, companion } = useGameStore.getState(), weapon = weaponOf(pieces, TAM, companion.loadout);
  return weapon && wielded(weapon);
}

/** Tam's side of the fight: `companionStrike()`'s own damage instead of
 *  either defenderStrike() or villagerStrike(). Kill bookkeeping is
 *  resolveEnemyKill's 'companion' cause, which mirrors engage_threat's (kill
 *  recorded, loot dropped, player told) plus, as of Wave 54 (E2),
 *  `gainCompanionXp` — his own leveling record, not `gainDefenderXp` — see
 *  this file's own header. Same 15/kill `gainDefenderXp` already uses — no
 *  new tuning needed.
 *
 *  `leash` (Tam's alone) is what makes the state
 *  machine drop a chase that has carried him too far from the player; the
 *  `within_leash` consideration below is the half that stops it being picked
 *  straight back up. Tam's own HP/downed record (game/companion.ts) is owned
 *  by the enemies' blows (game/enemyAi/blows.ts). */
const FIGHTER: MeleeFighter = {
  config: COMBAT.engageCompanion,
  foe: tamsFoe,
  leash: tamsLeash,
  isDowned: (agent) => registerCompanionCombat(agent.id).state === 'downed',
  blow: () => {
    const arms = tamsArms();
    return { damage: companionStrike(arms?.times), weapon: arms?.weapon, cause: { by: 'companion' } };
  },
  pace: () => tamsArms()?.pace ?? 1,
  heals: (agent, much) => {
    const his = registerCompanionCombat(agent.id);
    his.hp = Math.min(his.maxHp, his.hp + much);
  },
  // G-10 · his loadout's swing — sword and shield with none, as Companion.tsx draws him; never the bow's crossbow, which
  // he is not drawn with
  swingClip: () => attackClip(loadoutArms(useGameStore.getState().companion.loadout ?? 'sword_shield', false)),
};

/** Same straight-through ramp engage_threat/engage_threat_villager use: the
 *  bool gates already guarantee a real, near, undowned, dedicated combatant
 *  behind this number, so a little threat is just a little urgency. */
const threatCurve: Curve = { type: 'linear', m: 1, k: 1, b: 0, c: 0 };

export const ASSIST_LEADER: Action = {
  id: 'assist_leader',
  category: 'combat',
  weight: 3.0, // CATEGORY_WEIGHT.combat — engage_threat's own value, not follow_leader's 'companion' one
  interruptPriority: 8, // CATEGORY_INTERRUPT_PRIORITY.combat — clears follow_leader's 5 outright
  minDuration: 1.5, // engage_threat's own value: one swing's worth of commitment
  cooldown: 0,
  considerations: [
    {
      // The capability gate — Tam's own, distinct from both engage_threat's
      // `is_defender` and engage_threat_villager's courage/proximity/tier
      // set. See this file's own header for why none of those apply here.
      name: 'is_companion',
      input: (agent) => (agent.archetype === 'companion' ? 1 : 0),
      curve: BOOL_CURVE,
    },
    {
      name: 'not_downed',
      input: (agent) => (registerCompanionCombat(agent.id).state === 'downed' ? 0 : 1),
      curve: BOOL_CURVE,
    },
    // (whom the player has marked he goes for, as far off as they are)
    { name: 'threat_present', input: (agent) => (markedFor(agent) ? 1 : agent.bb.threatLevel), curve: threatCurve },
    {
      name: 'hostile_believed',
      input: (agent) => (tamsFoe(agent) ? 1 : 0),
      curve: BOOL_CURVE,
    },
    {
      // Verification fix — the REAL leash, as a scoring gate rather than a
      // one-off check inside the Activity's own update(). A bool return from
      // update() (SUCCESS/FAILURE) only ends THIS activity instance; it does
      // nothing to `assembleCandidates`' own next scoring pass, which reruns
      // every consideration fresh — so an update()-only check that returns
      // SUCCESS the instant Tam crosses leashDistance was confirmed live to
      // be no fix at all: `hostile_believed`/`threat_present` were both still
      // true a tick later (nothing about the belief changed), assist_leader
      // simply won again, and a brand-new Activity picked the chase right
      // back up — measured running Tam out to 43+ metres from the player, more
      // than double leashDistance, with the SUCCESS/restart cycle invisible
      // in play. Gating the ACTION itself is what actually sticks: past
      // leashDistance this scores the whole action to 0 (same bool-multiply
      // shape as `not_downed` above), so `follow_leader` (never gated by
      // this) wins the very next think tick and stays won — tier A/B/C think
      // at 10/5/2 Hz (lod.json), so the worst case is under half a second.
      name: 'within_leash',
      input: (agent) => (fromPlayer(agent.position) <= tamsLeash(agent) ? 1 : 0),
      curve: BOOL_CURVE,
    },
  ],
  createActivity: () => new MeleeEngageActivity(FIGHTER),
};
