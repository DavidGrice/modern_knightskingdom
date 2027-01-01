// CLN-13 · the blows an enemy's swing (engage.ts) lands, each its mark's own: at one of the player's side — a sworn
// guard, Tam, a villager who chose to fight — at the player, and at a piece of the keep (G-03: or of the player's walls).
// Each sets the enemy's next cooldown first, as it always did. G-06 · and a thief's grab at the stores (takeFromStore),
// on the same cooldown. (A siege crew's shot from its engine is siegeEngine.ts's.)
import { damagePlayer, foeCalled, resolveDuel, fireSpellBolt, ATTACK_DMG, ATTACK_CD, type EnemyData } from '@/game/combat';
import { wayOf } from '@/game/combat/ways';
import { comesThrough } from '@/game/crafting/allies';
import type { Strike } from '@/game/crafting/guard';
import { TAM } from '@/game/crafting/pieces';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import { playerState } from '@/game/playerState';
import { inSight } from '@/game/navgrid';
import { onGround } from '@/game/ground';
import { feetOf } from '@/game/hitbox';
import { RAID_SIEGE_DMG } from '@/game/data/enemies';
import { PERK_FX } from '@/game/data/effects';
import { COMPANION_ID } from '@/game/data/companion';
import { allyState } from '@/game/allies';
import { guardAt, type DefenderState } from '@/game/defenders';
import { nameOfPlace } from '@/game/garrisons';
import { downedFor } from '@/game/infirmary';
import { villagerCombatState } from '@/game/villagerCombat';
import { companionCombatState } from '@/game/companion';
import { clearCombatState } from '@/ai/actions/combatState';
import { reportAgentDamaged } from '@/ai/perception/Senses';
import { agentManager } from '@/ai/core/AgentManager';
import { GRAB_EVERY, RUN_HAUL, haulOf, nextGrab } from '@/game/plunder';
import { raidDowned } from '@/game/directors/state';
import { bark } from '@/game/barks';
import { bandSays } from '@/game/villageVoices';
import { RANGED_ATTACK_CD, RANGED_DMG, type RangedProfile } from './engage';
import type { KeepPiece } from './targeting';
import { gameClock } from '../clock';

/** a caster's spell bolt's damage (its range and cooldown are engage.ts's) */
export const CASTER_SPELL_DMG = 1.3;

/** The blow at one of the player's side, whose feet are `at`: the next cooldown, then the damage, handed to `hurt`. A
 *  crossbow's bolt needs a clear shot at him; a blade that reaches him has nothing between them. */
function blowAtAlly(data: EnemyData, { pieces }: GameState, who: string, at: () => { x: number; y: number; z: number }, hurt: (dmg: number) => void): void {
  data.mob.attackCd = data.ranged ? RANGED_ATTACK_CD : ATTACK_CD[data.kind];
  if (!data.ranged || inSight(feetOf(data.mob), at(), data.world ?? null)) {
    // (what they wear keeps some of it off, by what it is made of)
    const strike: Strike = { by: data.ranged ? 'shots' : wayOf(data) === 'spell' ? 'spells' : 'blows', dead: data.kind === 'skeleton' };
    hurt((data.ranged ? RANGED_DMG : ATTACK_DMG[data.kind]) * data.scale * comesThrough(pieces, who, strike));
  }
}

/** A sworn guard: on the ground, or on the battlements beside a raider who climbed to them (`onWall`). His knock-down is
 *  looked at whether or not the shot was clear. */
export function blowAtGuard(data: EnemyData, st: GameState, guard: DefenderState, id: string, onWall: boolean): void {
  blowAtAlly(data, st, id,
    () => guardAt(guard),
    (dmg) => {
      guard.hp -= dmg * st.gifts.guardHurtTimes;
      // Wave 41 · §6.3's damage-memory term (Senses.ts), same AI-clock
      // call the Tam and villager blows below already make — a sworn
      // defender finally has a real Agent (archetype defenderObserver,
      // rosterSync.ts) for this to reach.
      reportAgentDamaged(id, agentManager.now);
    });
  if (guard.hp <= 0 && guard.state === 'ok') {
    guard.state = 'downed';
    guard.downedUntil = gameClock.now() + downedFor(st.buildings, data.world ?? null);
    if (data.raid) raidDowned.add(id); // G-07 · for the raid's report, should the raid be settled
    const name = st.villagers.find((v) => v.id === id)?.name;
    bark('defenderDown', { at: guard, raid: data.raid, by: { guard: name ? { id, name } : undefined } }); // G-09 · in the defenders' own voice (GenG)
    // (whoever is not one of the player's own falls without a word: in a battle there are many)
    if (!name && allyState[id]) { guard.downedUntil = Infinity; return; }
    st.notify(`${name ?? 'A defender'} is knocked down defending ${onWall ? 'the battlements' : data.world ? nameOfPlace(data.world) : 'the homestead'}!`);
  }
}

/** Tam, standing at `at`: fought back at as a sworn guard is. */
export function blowAtTam(data: EnemyData, st: GameState, at: { x: number; z: number }): void {
  blowAtAlly(data, st, TAM,
    () => onGround(data.world, at),
    (dmg) => {
      const ccs = companionCombatState[COMPANION_ID];
      if (ccs) {
        ccs.hp -= dmg;
        // §6.3's damage-memory term (Senses.ts) — same AI-clock call
        // every other damage path into this system already makes.
        reportAgentDamaged(COMPANION_ID, agentManager.now);
        if (ccs.hp <= 0 && ccs.state === 'ok') {
          ccs.state = 'downed';
          ccs.downedUntil = gameClock.now() + downedFor(st.buildings, data.world ?? null);
          clearCombatState(COMPANION_ID); // stop a now-stale swing/approach
          st.notify('Tam is knocked down defending you!');
        }
      }
    });
}

/** A villager who chose to fight, and is fought back at. */
export function blowAtVillager(data: EnemyData, st: GameState, villager: { id: string; x: number; z: number }): void {
  blowAtAlly(data, st, villager.id,
    () => onGround(data.world, villager),
    (dmg) => {
      const vcs = villagerCombatState[villager.id];
      if (vcs) {
        vcs.hp -= dmg;
        // §6.3's damage-memory term (Senses.ts) is told by the AI's own clock
        // (`agentManager.now`, in seconds), not by the game's
        reportAgentDamaged(villager.id, agentManager.now);
        if (vcs.hp <= 0 && vcs.state === 'ok') {
          vcs.state = 'downed';
          vcs.downedUntil = gameClock.now() + downedFor(st.buildings, data.world ?? null);
          clearCombatState(villager.id); // stop a now-stale swing/approach
          const name = st.villagers.find((v) => v.id === villager.id)?.name ?? 'A villager';
          st.notify(`${name} is knocked down defending the homestead!`);
        }
      }
    });
}

/** The blow at the player, from wherever the raider stands: on the ground, or up on a wall. */
export function fireAtPlayer(data: EnemyData, rangedProfile: RangedProfile) {
  const m = data.mob;
  const st = useGameStore.getState();
  m.attackCd = rangedProfile ? rangedProfile.cd : data.kind === 'storm'
    // Silver Tongue trade-off perk: its own upside is trade prices
    // (the store's sellItem/buyOffer) — the cost is Storm striking
    // faster here, the same direction reputation already pushes this
    // cooldown, so a Silver Tongue holder meets a permanently
    // "further into the escalation" Storm rather than a new curve
    ? Math.max(0.55, ATTACK_CD.storm - (st.reputation['storm'] ?? 0) * 0.006
      - (st.perks.includes('silver_tongue') ? PERK_FX.silver_tongue.stormCooldownCut : 0))
    : ATTACK_CD[data.kind];
  const clear = () => inSight(feetOf(m), playerState, data.world ?? null);
  // a duel with Storm ends the instant either side lands a blow —
  // no lingering damage, just resolution (see combat.ts's resolveDuel)
  if (data.ranged) {
    if (clear()) damagePlayer(RANGED_DMG * data.scale, { arrow: true });
  } else if (wayOf(data) === 'spell') {
    // a spell that flies, and can be stepped out of the way of — but none is loosed at a wall
    if (clear()) fireSpellBolt(data, CASTER_SPELL_DMG * data.scale);
  } else if (data.kind === 'storm') resolveDuel(false, data.id);
  // Wave 40 (A6) · the one and only enemy-melee-vs-player path — opts
  // in to parry timing (damagePlayer's own parry branch checks
  // opts.melee before it does anything, and stamps opts.attacker's
  // cooldown/position on a successful parry). Every other
  // damagePlayer call site (the ranged bandit above, the caster's bolt,
  // the arena tick, siege splash) stays untouched and defaults
  // `opts` to undefined — parry is deliberately melee-only.
  else damagePlayer(ATTACK_DMG[data.kind] * data.scale, { melee: true, attacker: data });
}

/** A finished piece of the keep a raider stands against (targeting.ts's keepInReach), battered with its kind's own
 *  siege damage — or (G-03) one of the player's own walls or gates, which goes down a ruin to rebuild (G-05's rule for
 *  what a raid batters down), not to rubble. */
export function batterKeep(data: EnemyData, st: GameState, piece: KeepPiece): void {
  data.mob.attackCd = ATTACK_CD[data.kind];
  const dmg = (RAID_SIEGE_DMG[data.kind] ?? 8) * st.gifts.harmTimes;
  const cause = `was knocked down by ${foeCalled(data)}`;
  bandSays(data, 'wall');
  if (piece.buildingId) st.damageBuilding(piece.buildingId, dmg, cause, true);
  else if (piece.socketId) st.damageKeepPart(piece.socketId, dmg, cause, true);
}

/** G-06 · A thief's grab at the store: one bulk good out of the stores into his haul (plunder.ts's nextGrab — the
 *  biggest pile), every GRAB_EVERY seconds and with no cap on what a raid takes (OD-02). With his haul at RUN_HAUL, or
 *  nothing left to take, he runs for the road with it (step.ts's flight) — or, empty-handed, gives up thieving and
 *  fights. */
export function takeFromStore(data: EnemyData, st: GameState): void {
  data.mob.attackCd = GRAB_EVERY;
  const id = nextGrab(st.inventory);
  if (id) {
    if (!haulOf(data.carried)) { st.notify('A raider is robbing your stores!', false, 'warn'); bandSays(data, 'loot'); }
    st.addItems({ [id]: -1 });
    data.carried = { ...data.carried, [id]: (data.carried?.[id] ?? 0) + 1 };
  }
  if (id && haulOf(data.carried) < RUN_HAUL + st.gifts.thiefLoadPlus) return;
  leaveTheStore(data, st);
}

/** G-06 · A thief done with the stores — his haul full, nothing left to take, or (step.ts) no way to them: with goods
 *  on him he runs for the road (and stays a thief, his load on his back, as struckThief has it); empty-handed he gives
 *  up thieving and fights. */
export function leaveTheStore(data: EnemyData, st: GameState): void {
  const haul = haulOf(data.carried);
  if (haul) {
    data.mob.fleeing = true;
    st.notify(`A raider runs for the road with ${haul} of your goods!`, false, 'sack');
  } else {
    data.thief = false;
  }
}
