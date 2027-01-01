'use client';
// CLN-11 · split out of game/combat.ts unchanged: every blow the player takes funnels through damagePlayer —
// i-frames, armour, the wall ring, block and parry, and the knockout.
import { audio } from '@/lib/audio';
import { memoLast } from '@/lib/memo';
import { useGameStore } from '../store/gameStore';
import { playerState } from '../playerState';
import { resetDungeon } from '../dungeon';
import { standDown } from '../standDown';
import { guardOf, softens, through, type Strike } from '../crafting/guard';
import { suitOf, type Piece } from '../crafting/pieces';
import { PERK_FX } from '../data/effects';
import { vigilTimes } from '../chapel';
import { wakeAtDawn } from '../dayRollover';
import { worldEnv } from '../env';
import { fortDamageReduction } from '../fort';
import { settleRaid } from '../directors/raidSettle';
import { captainSawYouFall, isCaptainOut } from './captain';
import { gotAway } from '../plunder';
import { emitSound, SOUND_LOUDNESS } from '@/ai/perception/sounds';
import { noiseBeliefId } from '@/ai/perception/Belief';
import { PARRY_IFRAME_MS, PARRY_KNOCKBACK, PARRY_STAGGER_S, PARRY_STAMINA_COST, PARRY_WINDOW_MS } from '../data/melee';
import { combatState } from './state';
import { useEnemyStore, type EnemyData } from './enemyStore';
import { runKnockOutHooks } from '../knockOutHooks';
import { gameClock } from '../clock';

/** passive reduction from worn armor (+ the Ironclad perk) — stacks
 *  additively but capped, so a shield block (75% reduction) stays the
 *  primary defense rather than armor alone making the player untouchable. */
/** ...and that is the most of a blow that it all comes to */
export const MOST_REDUCTION = 0.45;

/** what the player has on: the finest of each kind, or the one they have chosen (crafting/pieces.ts) */
const suit = memoLast((pieces: readonly Piece[]) => Object.values(suitOf(pieces)));
/** ...and what its metals do for them, whoever strikes and however (crafting/guard.ts) */
export const playersGuard = memoLast((pieces: readonly Piece[]) => guardOf(suit(pieces)));

export function armorReduction(pieces: readonly Piece[], perks: string[] = []): number {
  // (a Castle-Crested plate with a helm and Ironclad runs into the ceiling, which is the point of having it: a shield block stays
  // the primary defense)
  let r = suit(pieces).reduce((sum, it) => sum + (it ? softens(it) : 0), 0);
  if (perks.includes('ironclad')) r += PERK_FX.ironclad.damageReductionPlus;
  return Math.min(MOST_REDUCTION, r);
}

/** what struck them, for the metal that they wear */
const strikeOf = ({ melee, arrow, spell, attacker }: { melee?: boolean; arrow?: boolean; spell?: boolean; attacker?: EnemyData }): Strike => (
  { by: melee ? 'blows' : arrow ? 'shots' : spell ? 'spells' : null, dead: attacker?.kind === 'skeleton' }
);

/** (`arrow`: what struck him is an arrow or a bolt, against which some shields are better; `spell`: a caster's) */
export function damagePlayer(amount: number, opts?: { melee?: boolean; arrow?: boolean; spell?: boolean; attacker?: EnemyData }) {
  // Wave 40 (A6) · the shared invincibility gate. Both the dodge-roll's own
  // burst and a successful parry (below) write iframeUntil — every damage
  // path in the game funnels through this one function (5 call sites,
  // grep-confirmed: ranged bandits, this melee branch, the caster's hostile
  // bolt in stepBolt, the arena's ambient tick, a siege vehicle's splash), so
  // one early-return here covers all of them for free, including dodging
  // away from a spell bolt or an explosion — deliberately, not an oversight.
  // Silent: no sound/flash/notify, matching genre convention that during an
  // i-frame window the hit simply didn't happen.
  if (gameClock.now() < combatState.iframeUntil) return;
  const st = useGameStore.getState();
  // Wave 8 · Sound Walls. A closed wall ring around the homestead takes a
  // fifth off every blow landed on you INSIDE it (game/fort.ts). Applied on
  // top of armour rather than into armorReduction's own capped pool, because
  // they are two different investments: plate is what you wear, the ring is
  // what you built, and a knight in full harness behind a finished wall should
  // feel both.
  // (what the metal does is on top of that pool too: a gold plate keeps off a spell, however much it takes off any blow)
  const guard = playersGuard(st.pieces);
  let dmg = amount * (1 - armorReduction(st.pieces, st.perks)) * through(guard, strikeOf(opts ?? {})) * (1 - fortDamageReduction());
  // what the shield of the great hall takes off as well (mosaic/gifts.ts), and a night of watching in a chapel
  dmg *= st.gifts.hurtTimes * (opts?.arrow ? st.gifts.arrowTimes : 1) * vigilTimes(st.landmarks, worldEnv.dayCount);
  if (combatState.blocking && (st.inventory.shield ?? 0) > 0 && combatState.stamina > 10) {
    // Wave 40 (A6) · a parry is a MELEE-only skill-reward on top of the
    // existing hold-block (genre-correct scope, and every ranged/caster/
    // siege damage path lacks an attacker reference to stagger anyway — see
    // opts.attacker's own comment). `opts.melee` is only ever set by
    // game/enemyAi/blows.ts's own melee-vs-player call site (fireAtPlayer).
    const parried = !!opts?.melee && (gameClock.now() - combatState.blockPressedAt) <= PARRY_WINDOW_MS;
    if (parried) {
      dmg = 0;
      combatState.stamina = Math.max(0, combatState.stamina - PARRY_STAMINA_COST);
      combatState.iframeUntil = Math.max(combatState.iframeUntil, gameClock.now() + PARRY_IFRAME_MS);
      audio.play('brick_collide', 1, false); // full volume, no detune — a sharper clang than the held-block hit
      if (opts?.attacker) {
        const a = opts.attacker;
        // reuses EnemyMob.attackCd as a stagger for free (the enemies' AI, game/enemyAi/, only
        // ever resets it to a SMALLER value when it reaches <=0 — forcing it
        // up from out here is never clobbered) — same trick the combo
        // finisher (melee.ts's landMeleeHit) uses, zero new AI-state machine either place.
        a.mob.attackCd = Math.max(a.mob.attackCd, PARRY_STAGGER_S);
        const pdx = a.mob.x - playerState.x, pdz = a.mob.z - playerState.z, pd = Math.hypot(pdx, pdz) || 1;
        a.mob.x += (pdx / pd) * PARRY_KNOCKBACK;
        a.mob.z += (pdz / pd) * PARRY_KNOCKBACK;
      }
      st.notify('Parry!', true, 'shield');
    } else {
      dmg = Math.max(0, Math.round(dmg * 0.25 * 10) / 10); // unchanged — the existing hold-block reward stays exactly as good
      combatState.stamina = Math.max(0, combatState.stamina - 14 * st.gifts.blockStaminaTimes * (1 - guard.effort));
      audio.play('brick_collide', 0.7);
    }
  } else {
    audio.play('thud', 0.9);
  }
  combatState.hp = Math.max(0, combatState.hp - dmg);
  combatState.flash = 0.55;
  // NPC_AI_SPEC §6.2 — a blow landing on the player is the loudest thing that
  // happens in this game, and it is exactly the kind of event the spec wants
  // NPCs to hear rather than see. Emitted here, right beside the `audio.play`
  // above, so what an NPC hears and what the player hears cannot drift apart.
  // The source is `noise:combat`, not `player`: what carries is "a fight, over
  // there" — an unattributed hostile cue that raises threat and seeds a
  // fuzzed-position belief — not the player's own identity, who is never
  // hostile (see perception/Belief.ts's id scheme).
  emitSound(playerState.x, playerState.z, SOUND_LOUDNESS.playerStruck, 'combat',
    noiseBeliefId('combat'), st.destination ?? null);
  if (combatState.hp <= 0) {
    combatState.hp = combatState.maxHp;
    combatState.stamina = combatState.maxStamina;
    // Whatever panel was open is shut. A panel does not stop the world — the enemies stand down only for a pause —
    // so the blow that fells the player can land while the Satchel or the Crafting book lies open; he used to come
    // to where he was carried with it still up, and the book went on working for the forge he had been carried away
    // from (ROADMAP.md, "a knock-out left an open panel up"). Ahead of the arena's early return below: being put
    // down outside the ring is a knock-out too.
    st.setPanel('none');
    // And whatever he was in the middle of ends where he falls (game/standDown.ts), as at the knighting: a rider is got
    // off, his horse left there; a crew is stepped down from the engine, whose position used to pull him from the spawn
    // meadow straight back to it; a ram or a cart is let go and its place settled where it stands — they used to be
    // carried off with him (ROADMAP.md, "a knock-out never stood the player down").
    for (const id of standDown()) st.settleCart(id);
    // requested 2026-08-03: the arena's own "respawn just outside, redo"
    // rule, checked and returned BEFORE the general path below — per this
    // function's own long-standing comment (just below) anticipating
    // exactly this. Reuses gameStore's leaveArena() (teleport + notify)
    // rather than duplicating it; deliberately no worldEnv.time jump — "a
    // redo, not a punishment" (ROADMAP), unlike the general knockout below.
    if (st.destination === 'arena') {
      st.leaveArena();
      audio.play('horn', 0.5);
      return;
    }
    // (both before a raid is settled for it, and its captain spoken of)
    captainSawYouFall(st);
    st.loseLed('ran', isCaptainOut);
    combatState.teleportTo = [0, 26]; // back to the spawn meadow
    // a knockout away from home (the Sealed Crypt is the first destination
    // with real killable-by-the-player-taking-damage enemies) must also
    // clear `destination` — otherwise the player lands at home-world
    // coordinates while collision/ground-height code still thinks they're
    // at the (very distant) dungeon origin, and the next frame's circular
    // wander-bound clamp yanks them straight back toward it
    if (st.destination) {
      useGameStore.setState({ destination: null });
      resetDungeon();
    }
    // A real 0-HP state (requested 2026-07-28): explicitly not a game-over —
    // a forced recovery. Jumps to just-before-sunrise, the same dawn value
    // gameStore's own sleep() uses for a bed, and clears whatever was
    // pressuring the player. useEnemyStore holds both raid AND dungeon-room
    // enemies (spawn()'s own dungeonRoom param) in one flat array, so one
    // clear() here despawns both: the raid that knocked the player out is
    // called off, and any dungeon-room fight is abandoned along with the
    // layout reset above (an orphaned dungeon-room enemy surviving a
    // discarded layout was already a latent gap this incidentally closes).
    // G-07 · a home raid with raiders still standing is not simply called off: the garrison fights on without him, and
    // the raid is settled as that fight goes — held, pressed or lost, with what it cost (directors/raidSettle.ts; the
    // raid director's next tick then pays a raid beaten back, or none for one lost) — whether he fell at home or away
    // (the clear below takes the home raid either way). F-17 called every such raid lost.
    settleRaid(useGameStore.getState());
    // G-06 · and a thief still on his feet anywhere else gets away with what he carried, as one off the map's edge does
    // (one falling has dropped it already: kill.ts)
    const enemies = useEnemyStore.getState();
    for (const e of enemies.enemies) if (e.mob.state !== 'dying') gotAway(st, e.carried, e.who);
    enemies.clear();
    // G-16b · and what else a knock-out ends (knockOutHooks.ts): a siege he falls in is lost with the fight — ended
    // before the dawn below, which then mends the band's walls (game/strongholdSiege.ts)
    runKnockOutHooks();
    wakeAtDawn(); // just before sunrise — G-04: the next day's, as a night's sleep is
    st.notify('You were knocked out. You wake at dawn, back at your homestead.', true, 'sun');
    audio.play('horn', 0.5);
  }
}
