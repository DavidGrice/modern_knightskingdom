// CLN-13 · Cedric's camp guards at The Rival Castle: Gilbert and a bandit, kept at two on a cooldown while his camp
// is known, he is free, and the player is not sworn to him; and two by his banner (bannerWatchDirector). G-15b · and an outlaw
// band's at its hideout: its sentries and its crossbowmen (hideoutGuardDirector).
import { atTheirCamp, useEnemyStore, type EnemyData } from '@/game/combat';
import type { GameState } from '@/game/store/gameStore';
import { CEDRIC_CAMP, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD, inCedricsCamp } from '@/game/data/world';
import { BANNER_AT, BANNER_WATCH, looksFor } from '@/game/data/finds';
import { HIDEOUT_AT } from '@/game/data/hideouts';
import { hideoutOf } from '@/game/hideouts';
import { siteById } from '@/game/sites/sites';
import { crossbowmenPosts, sentriesAt, sentrySpots } from '@/game/strongholds';
import { castleSiege } from '@/game/castleState';
import { isGathering } from '@/game/war';
import { assaultOf } from '@/game/assault';
import type { Counter, Spawn } from './types';

export function campGuardDirector(st: GameState, list: EnemyData[], spawn: Spawn, campGuardTimer: Counter): void {
  // Cedric's camp guards (Phase 20: the camp sits at The Rival Castle now)
  // — spawned only while actually visiting his world, and never for an
  // ally of his banner
  if (st.destination === CEDRIC_WORLD
    && st.completedQuests.includes(CEDRIC_REVEAL_QUEST) && !st.defeatedCedric && st.alliance !== 'cedric' && !isGathering(st) && !castleSiege.on) {
    campGuardTimer.current -= 1;
    const guards = list.filter((e) =>
      !e.raid && e.mob.state !== 'dying' && (e.kind === 'gilbert' || e.kind === 'bandit')
      && Math.hypot(e.mob.homeX - CEDRIC_CAMP.x, e.mob.homeZ - CEDRIC_CAMP.z) < 8);
    if (guards.length < 2 && campGuardTimer.current <= 0) {
      campGuardTimer.current = 20 + Math.random() * 10;
      const [gilbert, bandit] = [inCedricsCamp(3, 2), inCedricsCamp(-3, -2)];
      spawn('gilbert', gilbert.x, gilbert.z, false);
      spawn('bandit', bandit.x, bandit.z, false);
    }
  }
}

/** Two of Cedric's men by the banner on his new walls, while somebody has come to take it down for the King (data/finds.ts): there
 *  as the player arrives, and made up a minute after both are beaten. Once he is behind bars himself nobody stands by it any
 *  more. */
export function bannerWatchDirector(st: GameState, list: EnemyData[], spawn: Spawn, timer: Counter): void {
  if (st.destination !== BANNER_AT.world) { timer.current = 0; return; }
  if (st.defeatedCedric || st.alliance === 'cedric' || !looksFor('cedricsBanner', st)) return;
  if (list.some(({ mob }) => mob.state !== 'dying' && BANNER_WATCH.some((at) => Math.hypot(mob.homeX - at.x, mob.homeZ - at.z) < 1))) { timer.current = 60; return; }
  timer.current -= 1;
  if (timer.current > 0) return;
  for (const { x, z } of BANNER_WATCH) spawn('bandit', x, z, false);
}

/** G-15b · the band's men's cooldown, in the director's ticks (1 Hz): its losses are made up GUARD_COOLDOWN and up to
 *  GUARD_SPREAD more after the tick that first finds it short — one countdown for the band, so a man lost while it runs
 *  is made up with the first. A timer set above the two together is none of the
 *  director's own: a probe's hold (1e9), which keeps it from making up any man, as the player comes too. */
const GUARD_COOLDOWN = 20;
const GUARD_SPREAD = 10;

/** G-15b · An outlaw band's men at its hideout, while the player is at its destination: a sentry a strength, two at
 *  most, plain bandits — never Gilbert, who is Cedric's and stays at his camp — by its fire, or before its stronghold's
 *  gate; and from 4 a crossbowman on each of its wall-walks that strength mans (game/strongholds.ts). Hostile to every
 *  allegiance (OD-20): a player sworn to Cedric meets them too. A band scattered or burnt out keeps nobody there. Its
 *  men are made up to what its strength calls for, each to his own spot or post, wherever they have wandered: at once
 *  as the player comes (`guardAt`: the band's destination he was at on the last tick, none once he is elsewhere — and,
 *  as at a session's start, the timer then 0), and a man lost while he is there on the cooldown, counted from the tick
 *  that first finds the band short (one countdown for all its men) (the timer ran on below 0 while all were up, and the first man felled stood again at
 *  the next tick). They stay while he is away, as Cedric's guards do, and as he comes those its strength no longer
 *  calls for are taken away (useEnemyStore's remove): beaten back from 4, a band kept its crossbowmen on its walls,
 *  shooting, and the camp's two stood walled in the bailey of a stronghold risen while he was away. */
export function hideoutGuardDirector(
  st: GameState, list: EnemyData[], spawn: Spawn, guardTimer: Counter, guardAt: { current: string | null },
): void {
  const site = st.destination ? HIDEOUT_AT[st.destination] : undefined;
  if (!site) {
    guardAt.current = null;
    return;
  }
  const arrived = guardAt.current !== site.destination;
  guardAt.current = site.destination;
  // G-16a · while the player storms the camp its men are what he must cut down: none made up, nor taken away
  if (assaultOf(site.destination)) return;
  const strength = hideoutOf(st.hideouts, site.destination)?.strength ?? 0;
  const stronghold = siteById(st, site.id);
  const spots = sentrySpots(site, stronghold).slice(0, sentriesAt(strength));
  const posts = crossbowmenPosts(stronghold, strength);
  // a spot is kept by the man whose home it is, wherever he has wandered (as Cedric's guards are counted by theirs):
  // the camp's sentries, walled in its bailey when its stronghold rose round them, keep no gate
  const keeps = (e: EnemyData, at: { x: number; z: number }) =>
    !e.mob.postSocket && Math.hypot(e.mob.homeX - at.x, e.mob.homeZ - at.z) < 1;
  let band = list.filter((e) => atTheirCamp(e) && e.mob.state !== 'dying' && (e.world ?? null) === site.destination);
  if (arrived) {
    const called = (e: EnemyData) => (e.mob.postSocket ? posts.some((p) => p.socket === e.mob.postSocket) : spots.some((at) => keeps(e, at)));
    for (const e of band) if (!called(e)) useEnemyStore.getState().remove(e.id);
    band = band.filter(called);
    if (guardTimer.current <= GUARD_COOLDOWN + GUARD_SPREAD) guardTimer.current = 0;
  }
  const spotsOpen = spots.filter((at) => !band.some((e) => keeps(e, at)));
  const postsOpen = posts.filter((post) => !band.some((e) => e.mob.postSocket === post.socket));
  if (!spotsOpen.length && !postsOpen.length) {
    // all up: the cooldown kept whole for the next loss
    if (guardTimer.current < GUARD_COOLDOWN) guardTimer.current = GUARD_COOLDOWN + Math.random() * GUARD_SPREAD;
    return;
  }
  if (guardTimer.current > 0) {
    guardTimer.current -= 1;
    return;
  }
  for (const at of spotsOpen) spawn('bandit', at.x, at.z, false);
  for (const post of postsOpen) {
    spawn('bandit', post.x, post.z, false);
    // a crossbowman, up on his post: on the walk, facing out over the parapet, and that wall's to fall with
    // (enemyAi/climb.ts's walkwayStands)
    const man = useEnemyStore.getState().enemies.at(-1);
    if (man) {
      man.ranged = true;
      Object.assign(man.mob, { elevated: true, postY: post.y, yaw: post.yaw, postSite: site.id, postSocket: post.socket });
    }
  }
  guardTimer.current = GUARD_COOLDOWN + Math.random() * GUARD_SPREAD;
}
