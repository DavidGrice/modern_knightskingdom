// CLN-13 · the raid on the homestead: started once the homestead is established (bandits led by Gilbert or Cedric —
// or, for a player sworn to Cedric, the crown's knights — sometimes with a ram or a siege ladder), and resolved when
// the last raider is gone — with its spoils, unless the player's knock-out called it off; and the siege ladder's climb
// slots freed as raiders fall. G-03 · each raid comes at the homestead from its own sides (approach.ts), its ram by the
// road and its ladder on the wall nearest where its raiders come. G-04 · at any hour, by the hour's odds
// (raidTiming.ts), never on top of another major event (game/majorEvents.ts), and never unannounced: the horn sounds,
// and the raiders come warningLeadTime() seconds later. G-06 · as many as the homestead's stores are worth (raidSize),
// every other one behind the leader a thief come to strip them (game/plunder.ts); and its end — which waits for the
// last thief to fall or get away — names the goods lost and the goods taken back. G-07 · a raid the player falls out of
// is settled as his garrison's fight goes (raidSettle.ts): knocked out, or away with the garrison fallen and raiders
// on the field, which nothing in the world would end. G-09 · the raid's voices are its own: Cedric's war cry and his
// taunt only when he leads it, the pack's hail in the raiders' own voice, never Weezil's (barks.ts). G-15a · whose raid
// it is is settled as the horn sounds (raidSource): the two outlaw bands' strength brings raids oftener, and those it
// adds are the bands' own, with more men and, from a strong one, the ram for certain (game/hideouts.ts). And a band's own
// captain leads it (game/captains.ts), whose fall or whose rise is settled here as the raid ends, whichever way it ended.
import { isOutlawed } from '../war';
import { ofRaid, useEnemyStore, type EnemyData, type EnemyKind } from '@/game/combat';
import type { GameState } from '@/game/store/gameStore';
import { isHomeBuilding, type ItemId } from '@/game/types';
import { worldEnv } from '@/game/env';
import { audio } from '@/lib/audio';
import { pick } from '@/lib/rng';
import { aName, capital } from '@/lib/words';
import { ITEMS } from '@/game/data/items';
import { CEDRIC_REVEAL_QUEST } from '@/game/data/world';
import { difficultyState, CASTER_TIER, SHIELDED_ELITE_TIER } from '@/game/difficulty';
import { roadEntry } from '@/game/data/road';
import { raiderRamState, ramSpawn, resetRaiderRam } from '@/game/raiderRam';
import { raiderLadderState, resetRaiderLadder, takesLadder } from '@/game/raiderLadder';
import { KEEP_SOCKETS } from '@/game/data/keep';
import { KEEP_SITE_ID, siteById, siteSocketWorld } from '@/game/sites/sites';
import { majorEventOn } from '@/game/majorEvents';
import { approachPoint, raidSeedFor, raidSides, sidesNamed } from './approach';
import { RAID_QUIET_DAYS, raidAdded, raidDue, raidSize, stockpileValue, thiefSlot, warningLeadTime } from './raidTiming';
import { captainOf, leaderOf, menAdded } from '@/game/captains';
import { captainCalls, captainComes } from '@/game/captainWords';
import { asCaptain, isCaptainOut } from '@/game/combat/captain';
import { isBeaten } from '@/game/combat/knockdown';
import { raidBeaten } from '@/game/villageVoices';
import { bandShouts, captainCallsOut } from '@/game/voices';
import { hideoutOf, hideoutPressure, knownBand, raidersAdded, raidersCalled, raidingBand, siegeSure, type RaidSource } from '@/game/hideouts';
import { goodsNamed, haulOf, raidHaul, resetRaidHaul } from '@/game/plunder';
import { raidAway, raidDowned, raidForce, raidPlan, raidTold } from './state';
import { garrisonStands, homeRaiders, raidDeed, settleRaid } from './raidSettle';
import { bark, newRaid, raidWatch } from '@/game/barks';
import type { Counter, Flag, Spawn } from './types';

/** Wave 37 (A3 remainder) · rolled once per plain-bandit filler slot in the
 *  ordinary raid (see raidArrives below): an occasional replacement
 *  once the player has climbed the difficulty curve far enough, one roll
 *  partitioned into three mutually-exclusive outcomes rather than two
 *  independent checks that could both fire on the same slot. */
function rollBanditFiller(): EnemyKind {
  const r = Math.random();
  if (difficultyState.tier >= CASTER_TIER && r < 0.18) return 'caster';
  if (difficultyState.tier >= SHIELDED_ELITE_TIER && r < 0.18 + 0.16) return 'shieldedElite';
  return 'bandit';
}

// G-09 · Cedric stands in a raid on the homestead: what his taunt at the player building under it waits on
raidWatch.cedricUp = () => useEnemyStore.getState().enemies.some((e) => e.raid && e.kind === 'cedric' && !e.world && e.mob.state !== 'dying');

export function pruneLadderClimbers(list: EnemyData[]): void {
  // Wave 58 (H4) addendum #8: a raider that dies or is removed frees its
  // climb slot — pruned here (1Hz is plenty; this only gates queue timing,
  // never a correctness-critical path) rather than intercepted at every
  // possible death call site (player melee/bolt, a defender, a villager,
  // the wall coming down under it — all already just set `state='dying'`
  // generically with no knowledge of this list).
  if (raiderLadderState.climbers.length) {
    raiderLadderState.climbers = raiderLadderState.climbers.filter((id) =>
      list.some((e) => String(e.id) === id && e.mob.state !== 'dying'));
  }
}

/** how long a raid goes on while the player is away before it is settled (seconds): a third of a day, several times what one takes
 *  that is fought out */
export const LONGEST_AWAY = 240;

export function raidDirector(st: GameState, list: EnemyData[], spawn: Spawn, raidCooldown: Counter, raidActive: Flag, raidLost: Flag): void {
  // bandit raids once the homestead is established. Wave 18 #5
  // bugfix: deliberately NOT gated on `st.destination` (unlike the
  // skeleton rise, nightSkeletons.ts) — every position this block touches is anchored
  // to roadEntry()/HOME_X/HOME_Z or the ram's own fixed ring, never the
  // player's own live position, so a raid can genuinely start, be fought
  // (by defenders and the keep, both of which already read all of
  // useEnemyStore rather than a world-filtered subset — see Defenders.tsx/
  // damageKeepPart), and resolve while the player is away visiting a
  // destination. This is what makes PROJECT_CONTEXT.md's "Instance
  // separation" claim — that raids deliberately keep resolving in real
  // time while the player is elsewhere — actually true; previously this
  // whole section was unreachable whenever `st.destination` was set, so an
  // already-in-progress raid could never even conclude: raidActive/
  // raidCooldown just hung until the player came home. The loud one-shot
  // stingers below (warcry/horn/voice barks) stay `!st.destination`-gated
  // on their own — ROADMAP.md's own TODO already called out that a raid
  // resolving while away should notify, not blare, and `st.notify` itself
  // (never gated) is what delivers that notification regardless of where
  // the player is.
  raidCooldown.current = Math.max(0, raidCooldown.current - 1);
  // G-07 · away, the raid goes on live (measured on main: two level-1 defenders beat off Gilbert and three in 36 s with
  // the player at The King's Approach); but with no defender standing, nothing ends it — the thieves strip the stores
  // and run, and the rest stand about the homestead for good. Once raiders have come up to it and the garrison is down
  // (or there is none), the raid is settled as lost, and the report waits for the player's return. Not while all who are
  // left lie beaten or run for the road: they are gone by themselves.
  // Nor does anything end it where the two sides cannot get at each other: guards up on the walls, say, and raiders who keep
  // out of their reach. After so long without the player it is settled as the fight stands (raidSettle.ts), whoever has it.
  // (What is left of Cedric's men once his siege is over is a raid like any other, if the player is away: they stood about the
  // homestead until he was back.)
  if (st.destination && !raidActive.current && majorEventOn() !== 'cedricSiege' && homeRaiders().length) raidActive.current = true;
  raidAway.current = raidActive.current && st.destination ? raidAway.current + 1 : 0;
  if (raidActive.current && st.destination && homeRaiders().some((e) => !e.mob.approaching && !e.mob.fleeing && !isBeaten(e))) {
    if (!garrisonStands(st)) {
      if (settleRaid(st, true)) st.notify('Word from home: nobody could defend the homestead, and the raiders took what they wanted.', true, 'scroll');
    } else if (raidAway.current > LONGEST_AWAY) settleRaid(st, true);
  }
  const raiders = list.filter(ofRaid);
  if (raidActive.current && raiders.length === 0) {
    raidActive.current = false;
    raiderRamState.active = false;
    raiderLadderState.active = false; // Wave 58 (H4) · same singleton cleanup as the ram
    raidPlan.sides = []; // G-04 · the raid is over: no sides for the ring round the map to tell
    const { source, captain } = raidPlan, deed = raidDeed();
    raidPlan.source = raidPlan.captain = null;
    // (one that was settled is written down already, and only one beaten back is not)
    if (!raidTold.current) st.recordEvent('raidWon', source ? raidersCalled(source, st.hideouts) : undefined);
    raidTold.current = false;
    // F-17 · no raiders left is not always a raid beaten back: a raid the player fell out of is settled at once
    // (raidSettle.ts), and one lost pays nothing; the cooldown it started with runs on, as a won raid's does. G-07 ·
    // what it cost was settled with it: the report names it all.
    if (raidLost.current) {
      raidLost.current = false;
      // G-07 · said as it was settled (raidSettle.ts's report): away, at the hour the garrison fell, with no night
      // between; and torn down only if the raiders wrecked anything
      const r = st.raidReport;
      const tore = !!r && r.ruined.length + r.razed.length > 0;
      st.notify(`The raiders have won. They ${r?.away ? 'are gone' : 'left before dawn'}, and they took${tore ? ' and tore down' : ''} what they could.` + haulReport(), true, 'warn');
    } else {
      const left = { plank: 4, stone: 4, iron_ore: 2 + st.gifts.oreLeftPlus };
      raidBeaten();
      st.notify(`The raid is beaten back! The ${source?.house === 'leo' ? 'knights' : 'bandits'} left ${goodsNamed(left)} behind for you.` + haulReport(), true, 'shield');
      if (source?.band) st.hideoutBeaten(source.band); // G-15a · and the band that sent it is the weaker for it
      st.addItems(left, 'grant');
      st.addXp('combat', 60);
      // a driven-off raider sometimes leaves gear behind — straight into the
      // Armory, ready to outfit the garrison that just held the line (real
      // weapons now drop here too, not just armor, since the Armory arms
      // defenders' loadouts as well as their helmet/chestplate)
      if (Math.random() < 0.4) {
        const drops: ItemId[] = ['helmet', 'chestplate', 'sword', 'shield', 'crossbow'];
        const piece = pick(drops);
        st.grantArmory(piece, 1);
        st.notify(`A raider left ${aName(ITEMS[piece].name)} behind. It is in your Armory now.`, true, 'helm');
      }
      if (!st.destination) audio.play('horn', 0.8);
    }
    resetRaidHaul();
    if (source?.band && captain) st.captainReturns(source.band, captain.n, deed);
  }
  // G-04 · a warning running counts down to the raiders' arrival
  if (raidPlan.incoming > 0) {
    raidPlan.incoming -= 1;
    if (raidPlan.incoming <= 0) raidArrives(st, list, spawn, raidActive);
    return;
  }
  const day = worldEnv.dayCount, hour = Math.floor(worldEnv.time * 24);
  const pressure = hideoutPressure(st.hideouts) * st.gifts.raidTimes; // G-15a (and the Dragon in the great hall)
  if (
    !raidActive.current &&
    raidCooldown.current <= 0 &&
    st.buildings.filter(isHomeBuilding).length >= 4 &&
    st.unlocks.includes('mining') &&
    !majorEventOn() &&
    (raidForce.current || raidDue(day, hour, pressure))
  ) {
    raidForce.current = false;
    raidWarning(st, raidCooldown, raidSource(st, raidAdded(day, hour, pressure)));
  }
}

/** G-06 · what a raid's end says of the stores: the goods its thieves got away with, and those taken back from the
 *  fallen, by name and count (game/plunder.ts's raidHaul) — nothing when no thief took anything */
function haulReport(): string {
  const lost = haulOf(raidHaul.lost) ? ` They got away with ${goodsNamed(raidHaul.lost)}.` : '';
  const back = haulOf(raidHaul.recovered) ? ` ${capital(goodsNamed(raidHaul.recovered))} came back to your stores.` : '';
  return lost + back;
}

/** G-15a · whose raid sets out. One the outlaws' pressure `added` is a band's, whoever the player is sworn to (OD-20).
 *  Any other is whoever's it always was: for a player sworn to Cedric the crown's knights, never Cedric's own people;
 *  for anyone else a band's, while either has any strength, and else the bandits under Gilbert — or, once his camp is known and
 *  while he is at large, now and then Cedric's, who leads it in person. */
function raidSource(st: GameState, added: boolean): RaidSource {
  const outlaws: RaidSource = { house: null, band: raidingBand(st.hideouts, worldEnv.dayCount) };
  if (added) return outlaws;
  if (isOutlawed(st)) return { house: 'leo', band: null };
  const cedricEligible = st.completedQuests.includes(CEDRIC_REVEAL_QUEST) && !st.defeatedCedric && st.alliance !== 'cedric';
  return cedricEligible && Math.random() < 0.35 ? { house: 'cedric', band: null } : outlaws;
}

/** G-04 · the horn: the raid is coming. Its plan is drawn now, so that the banner and the map can say from where,
 *  and its cooldown runs from now (the warning is the raid's first part). Away, the warning is a word from home: no
 *  horn, no banner — the raid still comes, and resolves, while the player is away (see raidDirector). */
function raidWarning(st: GameState, raidCooldown: Counter, source: RaidSource): void {
  raidCooldown.current = Math.max(240, worldEnv.dayLength * RAID_QUIET_DAYS);
  // G-03 · the raid's plan: its sides (approach.ts), drawn from the day's seed and kept for the map and the
  // informants (state.ts's raidPlan)
  raidPlan.seed = raidSeedFor(worldEnv.dayCount);
  raidPlan.sides = raidSides(raidPlan.seed);
  raidPlan.incoming = warningLeadTime(st, null) + st.gifts.warningPlus;
  raidPlan.source = source;
  const from = sidesNamed(raidPlan.sides);
  // G-15a · the watch knows a band whose hideout the player has found
  const band = knownBand(source, st.hideouts);
  const men = band ?? 'raiders';
  if (st.destination) {
    st.notify(`Word from home: ${men} are on the road to the homestead. They come from ${from}.`, true, 'horn');
  } else {
    audio.play('horn', 0.9);
    st.notify(`The horn sounds! ${capital(men)} are coming from ${from}. You have ${raidPlan.incoming} seconds to get ready.`, true, 'horn');
  }
}

/** the raiders come, at the end of their warning */
function raidArrives(st: GameState, list: EnemyData[], spawn: Spawn, raidActive: Flag): void {
  raidActive.current = true;
  resetRaidHaul();
  raidDowned.clear(); // G-07 · this raid's own
  newRaid(); // G-09 · no line heard in it yet
  let source = raidPlan.source ?? { house: null, band: null };
  // whose raid it is was settled as the horn sounded, and the player's oath may have changed since (main read it as the
  // raiders came): Cedric leads none he was taken before, nor one on a man sworn to him since; the crown sends no knights
  // against a man no longer sworn to Cedric; and a raid of no band's on a man sworn to him now is the crown's, as on main.
  // A band's raid is the band's, whoever he is (OD-20).
  const sworn = isOutlawed(st);
  if ((source.house === 'cedric' && (st.defeatedCedric || sworn)) || (source.house === 'leo' && !sworn)) {
    source = { house: null, band: raidingBand(st.hideouts, worldEnv.dayCount) };
  }
  if (sworn && !source.house && !source.band) source = { house: 'leo', band: null };
  raidPlan.source = source;
  // G-06 · how many follow the leader: a richer homestead draws a hungrier raid (it was always two) — G-15a: and a
  // band's brings more, the harder the two of them press
  // (a captain who has only just got out of the player's jail is still on the run, and his men come without him)
  const row = hideoutOf(st.hideouts, source.band), captain = row && !isCaptainOut(row.destination) ? captainOf(row) : null;
  // (and Cedric's Bull in the great hall has one of them think better of it: there are two at the least without it)
  const followers = raidSize(stockpileValue(st.inventory)) + (source.band ? raidersAdded(hideoutPressure(st.hideouts)) : 0) + (captain ? menAdded(captain.rank) : 0) + st.gifts.raidersPlus;
  // G-09 · the horn for every raid; the war cry (Cedric's own, snd053) only for one he leads, below
  if (!st.destination) audio.play('horn', 0.9);
  // N79 (requested 2026-07-28): raiders arrive by the road instead of
  // popping into existence on a ring around the homestead — spawned
  // loosely clustered around the same road entry point newcomers and
  // the merchant already walk in from (roadEntry()), each individually
  // routed in via the enemies' own walk in from the road
  // (game/enemyAi/movement.ts's walkIn) — G-03: to his own side of home.
  const entry = roadEntry();
  function roadSpawnPos(i: number): [number, number] {
    const a = (i / (followers + 1)) * Math.PI * 2;
    return [entry.x + Math.cos(a) * 3, entry.z + Math.sin(a) * 3];
  }
  // Wave 18 #5 bugfix: every spawn() call below now passes `null` as the
  // explicit 10th `worldOverride` arg — this block can now fire while
  // `st.destination` is set (see this block's own comment), and spawn()
  // otherwise stamps a new enemy's `world` from whatever destination the
  // player currently happens to be standing in. Without the override, a
  // raid triggered while away would tag its own raiders with the
  // player's CURRENT destination instead of home, so they'd never render
  // there (positioned at home's coordinates, thousands of units off) and
  // would vanish from view for good the moment the player came home
  // (home is destination null, no longer a `world` match).
  if (source.house === 'leo') {
    // Phase 19 alliance branch: pledge to Cedric and it's the CROWN that
    // comes for your homestead — a wave of royal knights, never Cedric's
    // own people (your allies now), and no Weezil bark in the pack
    st.notify('The crown calls you a traitor. Royal knights raid your homestead!', true, 'crown');
    for (let i = 0; i <= followers; i++) {
      const [sx, sz] = roadSpawnPos(i);
      spawn('royal', sx, sz, true, undefined, true, false, 1, false, null);
    }
  } else {
    // the bandit threat, exactly as before: once his camp is known and he's still at large, Cedric himself
    // occasionally leads the raid in person — a bigger, named wave
    // instead of another anonymous bandit party: his own real war cry,
    // snd053, and (G-09) his taunt, in place of his wordless greeting
    if (source.house === 'cedric') {
      if (!st.destination) {
        audio.play('warcry', 0.9);
        bark('cedricRaid');
      }
      st.notify('Cedric the Bull himself leads the raid on your homestead!', true, 'bull');
      const [sx, sz] = roadSpawnPos(0);
      spawn('cedric', sx, sz, true, undefined, true, false, 1, false, null);
    } else if (row && captain) {
      // a band's raid comes under its captain, whoever the player is sworn to (the outlaws are nobody's men, OD-20): the
      // pack hails in the raiders' own voice, and what the captain has to say is read
      const leader = leaderOf(row);
      if (!st.destination) {
        captainCallsOut(captain.called, captain.look, captainCalls(leader));
      }
      st.notify(captainComes(captain, leader, knownBand(source, st.hideouts)), true, 'swords');
      const [sx, sz] = roadSpawnPos(0);
      spawn('captain', sx, sz, true, undefined, true, false, 1, false, null);
      asCaptain(useEnemyStore.getState().enemies.at(-1)!, captain, row.destination);
      raidPlan.captain = { n: leader.n };
    } else {
      // Gilbert the Bad leads the raid, in his own real voice, and his pack
      // hails in theirs (G-09: it was Weezil's, who is not in it; and on the
      // voice channel it cut Gilbert's greeting off as it began)
      if (!st.destination) {
        audio.playVoice('greeting_gilbert', 0.85, bandShouts);
        bark('raidersCome');
      }
      st.notify('Gilbert the Bad leads a raid on your homestead!', true, 'swords');
      const [sx, sz] = roadSpawnPos(0);
      spawn('gilbert', sx, sz, true, undefined, true, false, 1, false, null);
    }
    // Wave 37 (A3 remainder): each plain-bandit filler slot can
    // occasionally roll a caster or a shielded elite instead, once the
    // difficulty curve allows it (rollBanditFiller, above)
    for (let i = 1; i <= followers; i++) {
      const [sx, sz] = roadSpawnPos(i);
      spawn(rollBanditFiller(), sx, sz, true, undefined, true, false, 1, false, null);
    }
  }
  // G-03 · each raider just spawned his own point on one of the plan's sides (drawn at the warning), in turn — G-06:
  // and every other one behind the leader (the first spawned) a thief
  const points: { x: number; z: number }[] = [];
  useEnemyStore.getState().enemies.filter((e) => e.raid && e.mob.approaching && !list.includes(e)).forEach((e, i) => {
    e.thief = i > 0 && thiefSlot(i);
    const at = approachPoint(e.mob, raidPlan.sides, i, e.id, raidPlan.seed);
    if (!at) return;
    e.mob.approachX = at.x;
    e.mob.approachZ = at.z;
    points.push(at);
  });
  // raiders occasionally bring their own ram — the same threat the
  // player's siege tools already pose, now aimed at the player's gate.
  // G-03 · rolled in by the road, from back along it past where the
  // raiders step on (raiderRam.ts's ramSpawn) — it started on a 34 m ring.
  // G-15a · with a band strong enough (siegeSure), the bands' raids bring it for certain, and the ladder below
  const siege = !!source.band && siegeSure(st.hideouts);
  if (siege || Math.random() < 0.4) {
    // full reset, not just `active = true` — a ram that was broken last
    // raid must not roll back in already wrecked and on 0 HP
    const at = ramSpawn();
    resetRaiderRam(at.x, at.z);
  }
  // Wave 58 (H4): a siege ladder sometimes joins too — a singleton, same
  // as the ram (game/raiderLadder.ts's own header comment) — gated on
  // the keep actually having a FINISHED wall-walk to put it against; a
  // bare keep, or one of nothing but low walls, a gatehouse and the great
  // hall, never gets one, since there's nothing worth climbing yet, nor
  // does a wall with something built close before it.
  // Difficulty-scaled, same shape raidStrength() itself uses (game/difficulty.ts).
  if (!raiderLadderState.active) {
    const castle = siteById(st, KEEP_SITE_ID);
    const walkwaySockets = castle ? KEEP_SOCKETS.filter((s) => takesLadder(s.id)) : [];
    if (walkwaySockets.length && (siege || Math.random() < Math.min(0.6, 0.25 + difficultyState.tier * 0.07))) {
      // G-03 · up against the wall-walk nearest where the raiders come: the middle of their approach points (the
      // road's entry with none) — it was any of them, picked at random, often the far side of the keep
      const n = points.length;
      const mean = n ? { x: points.reduce((a, p) => a + p.x, 0) / n, z: points.reduce((a, p) => a + p.z, 0) / n } : entry;
      const away = (id: string) => { const at = siteSocketWorld(castle!, id)!; return Math.hypot(at.x - mean.x, at.z - mean.z); };
      const targetSocket = walkwaySockets.reduce((a, b) => (away(b.id) < away(a.id) ? b : a));
      resetRaiderLadder(targetSocket.id);
    }
  }
}
