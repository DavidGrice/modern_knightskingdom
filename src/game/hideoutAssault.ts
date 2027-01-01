// G-16a · storming an outlaw band's camp and burning it out: the band's side of an assault (game/assault.ts runs it).
//
// What is stormed is a band's CAMP (game/strongholds.ts): at 0 there is nothing there, and from 3 its stronghold stands
// round the camp. G-16b · a stronghold with a way in (siegeCamp.ts's strongholdWayIn: its gate not standing shut — a band
// of 3's open gap among them — or any piece in ruins) is stormed through it as a camp is; one with none is besieged
// (game/strongholdSiege.ts), whose breach begins this same assault at its waves (stormHideout's `from`). A band beaten
// back below 3 keeps its walls, and they are stormed through alike. Walled, the band's sentries are its men on the
// ground — its crossbowmen up on the walk, where the player cannot follow, stay a hazard until the win — and its
// counter-attack comes up inside the bailey.
//
// It begins with no menu, as the player comes within STORM_REACH of the camp's fire or strikes one of its men first;
// not while another major event is on (a home raid included: it waits on the raid, and the raid on it). Then, in order:
// - 'sentries' — the band's men there as it begins must fall, or flee (directors/campGuards.ts makes none up
//   meanwhile);
// - 'waves' — the band's counter-attack (wavesFor): plain bandits, a share of them crossbowmen as any bandit's spawn,
//   walked in on waveDefense's timer from a ring about the fire, on the band's own ground (campGround: never in its
//   walls), and coming on at him wherever he stands; the last man of the last wave is their captain (game/captains.ts), who
//   does not run from here: the sure way to be rid of one (on the day that one has fallen there is none to come);
// - 'torch' — each tent and each pile of its stores set alight by E held at it (findTarget's torch target), burning
//   BURN_SECONDS (hideoutCamp.ts) with the fire's flames and left charred. All of them burnt is the win.
// The win: the band burnt out (hideoutSlice's burnHideout: strength 0, nothing grows for BURNT_DAYS — so no raid on its
// account, the pressure it added gone), a bounty by its strength, and once a share of the plunder ledger
// (storySlice's payPlunderShare); every man of the band still at its ground throws down his arms and goes (G-16b: its
// gate sentries and wall crossbowmen fought on, after it was burnt out, until the player next came). The loss — the player gone from the destination (a knock-out carries him home) or
// STORM_RADIUS from the fire: the band keeps its strength, its counter-attack's men go, what was burnt stands again
// (the band pitches its tents anew: nothing of an assault is kept), and its men felled are made up by the director —
// at once as he next comes, or on its cooldown if he stays. A load mid-assault finds the camp as it was. A dawn while
// it runs does not grow the band (hideouts.ts's grownHideouts): it would raise its stronghold round the fight.
import { useGameStore, type GameState } from './store/gameStore';
import { atTheirCamp, foesIn, useEnemyStore, type EnemyData } from './combat';
import { CAMP_FIRE, CAMP_PARTS, HIDEOUT_AT, SITE_HALF, hideoutSpot, type HideoutSite } from './data/hideouts';
import { captainAtCamp, type Captain } from './captains';
import { captainAtBay } from './captainWords';
import { asCaptain } from './combat/captain';
import { callAs, captainSpeaks } from './voices';
import { hideoutOf } from './hideouts';
import { BURN_SECONDS, campBurn, resetCampBurn } from './hideoutCamp';
import { campPoint } from './strongholds';
import { siteById } from './sites/sites';
import { strongholdWayIn } from './siegeCamp';
import { worldEnv } from './env';
import { roomFor, type Body } from './solidGeometry';
import { siteSolids } from './solids';
import { majorEventOn } from './majorEvents';
import { assaultPhase, assaultState, clearPhase, startAssault, tickAssault, wavesPhase, type AssaultLoss, type AssaultWords, type WavesRun } from './assault';
import { getNavGridOrNull } from './navgrid';
import { playerState } from './playerState';
import { goodsNamed, haulOf } from './plunder';
import { onSessionReset } from './store/sessionHooks';
import { audio } from '@/lib/audio';
import { exposeDebug } from '@/lib/debugHooks';
import { capital, counted } from '@/lib/words';

/** metres from the camp's fire at which the player's coming begins the assault */
export const STORM_REACH = 25;
/** metres from the fire past which he has given it up */
export const STORM_RADIUS = 60;
/** days a camp burnt out stays quiet: no growth is counted until then (hideouts.ts's grownHideouts) */
export const BURNT_DAYS = 5;
/** gold, and combat experience, a strength of the band burnt out is worth */
export const BOUNTY_PER_STRENGTH = 40;
const XP_PER_STRENGTH = 40;
/** seconds E is held at a tent or a pile of stores to set it alight — the construct hold's feel, a little longer */
export const TORCH_HOLD = 1.2;
/** the counter-attack comes from this far about the fire — inside the band's ground — a man every WAVE_INTERVAL s, the
 *  next wave WAVE_GAP s after the last of one is down, each coming on at the player for WAVE_ALERT s wherever he is */
const WAVE_RING: [number, number] = [14, 18];
/** G-16b · walled, from this far about the fire instead — the bailey, inside its walls' inner faces (13.6 m out from the
 *  middle) — and this far clear of each tent and pile of the camp */
const BAILEY_RING: [number, number] = [6, 11];
const CLEAR_OF_CAMP = 3;
const WAVE_INTERVAL = 1.5;
const WAVE_GAP = 5;
const WAVE_ALERT = 120;

/** G-16b · a stronghold's counter-attack, by its band's strength: three waves, the later ones bigger as it is stronger */
const STRONGHOLD_WAVES: Record<number, number[]> = { 3: [3, 3, 3], 4: [3, 4, 4], 5: [4, 4, 5] };

/** the band's counter-attack at `strength`: at 1 a wave of two, at 2 two waves of three — and walled (G-16b), three
 *  waves, of 9, 11 and 13 men at 3, 4 and 5: stormed through a breach after the siege, the band's sallies and its
 *  crossbowmen on the walls, the old wave of three a strength (four and five waves) was the longer half of it */
export function wavesFor(strength: number): number[] {
  return strength <= 1 ? [2] : strength === 2 ? [3, 3] : STRONGHOLD_WAVES[Math.min(5, strength)];
}

/** the band's men at its hideout, standing or falling: its sentries and its counter-attack (never a raid's) */
function bandMen(destination: string): EnemyData[] {
  return foesIn(destination).filter(atTheirCamp);
}
/** a man still in the fight: not falling, and not run off — one who has lost heart (enemyAi's morale) is out of it,
 *  and a player who ran him down went past STORM_RADIUS after him and lost the camp he had all but won */
const inFight = (e: EnemyData) => e.mob.state !== 'dying' && !e.mob.fleeing;
/** G-16b · one of them in the fight on its ground: a man up on its walls' walk is out of the player's reach */
const onGround = (e: EnemyData) => inFight(e) && !e.mob.elevated;
const stands = (id: number) => useEnemyStore.getState().enemies.some((e) => e.id === id && inFight(e));

/** the band whose camp the player stands at and can storm: one of 1 or more, and G-16b, walled in, its walls with a way
 *  in (siegeCamp.ts's strongholdWayIn) — a stronghold with none is besieged */
export function stormable(st: Pick<GameState, 'destination' | 'hideouts' | 'sites' | 'keep'>): HideoutSite | null {
  const site = st.destination ? HIDEOUT_AT[st.destination] : undefined;
  if (!site) return null;
  const strength = hideoutOf(st.hideouts, site.destination)?.strength ?? 0;
  if (strength < 1) return null;
  const walls = siteById(st, site.id);
  return walls && !strongholdWayIn(walls) ? null : site;
}

/** how much room a man needs who comes up on the band's ground: half a metre to every side, to over his head (metres) */
const manOn = (ground: number): Body => ({ r: 0.5, low: ground + 0.1, high: ground + 2 });

/** whether (x, z) is the band's own ground, where its counter-attack can come from: inside its square — all of
 *  it ground one can walk to (data/places.test.ts) — never in its walls (G-16b: whatever the grid says — its window
 *  follows the player, and past it says nothing), and, where the destination's grid has it, walkable there (no piece on
 *  it) */
export function campGround(site: HideoutSite, x: number, z: number): boolean {
  const at = hideoutSpot(site);
  if (Math.abs(x - at.x) > SITE_HALF || Math.abs(z - at.z) > SITE_HALF) return false;
  if (!roomFor(siteSolids(site.destination), [], x, z, manOn(site.groundY))) return false;
  const grid = getNavGridOrNull(site.destination);
  return !grid?.inBounds(x, z) || grid.isWalkable(x, z);
}

/** a man of the counter-attack's place for two draws (0-1): his bearing and how far out on the ring about the fire —
 *  null where that is not the band's ground. G-16b · walled, the ring is the bailey's, clear of the camp's parts. */
export function waveSpot(site: HideoutSite, a: number, r: number): { x: number; z: number } | null {
  const fire = campPoint(site, CAMP_FIRE);
  const walled = !!siteById(useGameStore.getState(), site.id);
  const [near, far] = walled ? BAILEY_RING : WAVE_RING;
  const angle = a * Math.PI * 2, out = near + r * (far - near);
  const p = { x: fire.x + Math.sin(angle) * out, z: fire.z + Math.cos(angle) * out };
  const camped = (part: (typeof CAMP_PARTS)[number]) => {
    const c = campPoint(site, part.at);
    return Math.hypot(p.x - c.x, p.z - c.z) < CLEAR_OF_CAMP;
  };
  if (walled && CAMP_PARTS.some(camped)) return null;
  return campGround(site, p.x, p.z) ? p : null;
}

/** what the player storms at a band's hideout: its stronghold (G-16b), or its camp */
const placeOf = (site: HideoutSite) => (siteById(useGameStore.getState(), site.id) ? 'stronghold' : 'camp');

/** one man of the counter-attack walked in on the band's ground (eight tries at a place), coming on at the player: the
 *  `captain`, or one of the others; his id, or null with no place found this tick */
function sendMan(site: HideoutSite, captain: Captain | null): number | null {
  for (let i = 0; i < 8; i++) {
    const p = waveSpot(site, Math.random(), Math.random());
    if (!p) continue;
    useEnemyStore.getState().spawn(captain ? 'captain' : 'bandit', p.x, p.z, false, undefined, false, !!captain, 1, false, site.destination);
    const man = useEnemyStore.getState().enemies.at(-1)!;
    man.mob.alertT = WAVE_ALERT;
    if (captain) {
      asCaptain(man, captain, site.destination);
      callAs(captainSpeaks(captain.called, captain.look), captainAtBay(captain), { at: p, cuts: true });
      useGameStore.getState().captainDefends(site.destination);
      useGameStore.getState().notify(`${captain.called} comes to defend the ${placeOf(site)}!`, true, 'swords');
    }
    return man.id;
  }
  return null;
}

/** the torch phase's tick: what is alight burns on; done once every part is charred */
function burnOn(dt: number): boolean {
  for (const [id, t] of Object.entries(campBurn.parts)) if (t > 0) campBurn.parts[id] = Math.max(0, t - dt);
  return CAMP_PARTS.every((p) => campBurn.parts[p.id] === 0);
}

/** Storm the camp at `destination` — from its sentries, or (G-16b, its stronghold breached) from its waves. False when
 *  there is no band there to storm, or an assault is under way already. */
export function stormHideout(destination: string, from: 'sentries' | 'waves' = 'sentries'): boolean {
  const site = HIDEOUT_AT[destination];
  const st = useGameStore.getState();
  const strength = hideoutOf(st.hideouts, destination)?.strength ?? 0;
  if (!site || strength < 1 || assaultState.on) return false;
  // G-16b · its men on the ground (onGround)
  const sentries = from === 'sentries' ? bandMen(destination).filter(onGround).map((e) => e.id) : [];
  const sizes = wavesFor(strength);
  let toCome = sizes.reduce((sum, size) => sum + size, 0);
  const send = () => {
    const band = hideoutOf(useGameStore.getState().hideouts, destination), man = sendMan(site, toCome === 1 && band ? captainAtCamp(band, worldEnv.dayCount) : null);
    if (man !== null) toCome -= 1;
    return man;
  };
  const waves = wavesPhase('waves', sizes, { intervalS: WAVE_INTERVAL, gapS: WAVE_GAP, send, stands });
  const started = startAssault({
    id: destination,
    world: destination,
    origin: campPoint(site, CAMP_FIRE),
    radius: STORM_RADIUS,
    phases: [clearPhase('sentries', () => sentries.filter(stands).length), waves, { id: 'torch', tick: burnOn }],
    win: () => campBurnt(site, strength),
    lose: (why) => fellBack(site, why, waves.run),
  }, from === 'waves' ? 1 : 0);
  if (!started) return false;
  resetCampBurn();
  campBurn.site = destination;
  audio.play('horn', 0.6);
  st.notify(`Attack ${site.band}' ${placeOf(site)}!`, true, 'swords');
  return true;
}

/** The win: the band burnt out, its bounty, and the ledger's share. */
function campBurnt(site: HideoutSite, strength: number): void {
  const st = useGameStore.getState();
  resetCampBurn();
  st.burnHideout(site.destination, BURNT_DAYS);
  st.recordEvent('campBurned', site.band);
  st.swayPlace(site.destination, 'camp');
  const bounty = BOUNTY_PER_STRENGTH * strength;
  st.addItems({ gold: bounty }, 'grant');
  st.addXp('combat', XP_PER_STRENGTH * strength);
  const share = st.payPlunderShare();
  audio.play('treasure', 0.8);
  st.notify(`The camp of ${site.band} is burned down! They are no danger to anybody for ${BURNT_DAYS} days. +${bounty} gold.`, true, 'flame');
  if (haulOf(share)) st.notify(`You took back goods that they had stolen from you: ${goodsNamed(share)}.`, true, 'sack');
  // G-16b · and its men still standing there — its gate sentries, its crossbowmen on the walls — give it up
  const enemies = useEnemyStore.getState();
  const left = bandMen(site.destination).filter((e) => e.mob.state !== 'dying');
  for (const e of left) enemies.remove(e.id);
  if (left.length) st.notify('The last of them drop their weapons and run.');
}

/** The loss: the band keeps its camp and its strength; the counter-attack's men go, and what was burnt stands again. */
function fellBack(site: HideoutSite, why: AssaultLoss, run: WavesRun): void {
  const enemies = useEnemyStore.getState();
  for (const id of run.men) enemies.remove(id);
  resetCampBurn();
  // a knock-out says its own word as it carries him home
  if (why === 'fled') useGameStore.getState().notify(`You leave the ${placeOf(site)} of ${site.band}. It is still theirs.`, true, 'flag');
}

/** each of the band's men's health as the last tick saw it, without what fire has taken of it (combat/bite.ts): a man for
 *  whom it has fallen since was struck now. A wound he carries is no strike — enemies at a template keep theirs, and do not heal — or every coming within STORM_RADIUS
 *  after a loss began the storm again, and lost it again walking on. Cleared while an assault runs and away from a
 *  stormable camp, so that what the first tick after sees is a seeding, never a strike. */
const lastHp = new Map<number, number>();
onSessionReset(() => lastHp.clear());

/** whether one of the band's men at `destination` was struck since the last tick (the record kept up to date) */
function struckNow(destination: string): boolean {
  let struck = false;
  const seen = new Set<number>();
  for (const e of bandMen(destination)) {
    seen.add(e.id);
    const was = lastHp.get(e.id), is = e.hp + (e.burnt ?? 0);
    if (was !== undefined && is < was - 1e-6) struck = true; // (sums of small burns do not come out even)
    lastHp.set(e.id, is);
  }
  for (const id of lastHp.keys()) if (!seen.has(id)) lastHp.delete(id);
  return struck;
}

/** One frame of the band's side (HideoutAssaultRunner.tsx): the assault under way ticked, or one begun as the player
 *  comes within STORM_REACH of a stormable camp's fire — or within STORM_RADIUS, striking one of its men now. */
export function tickHideoutAssault(dt: number): void {
  const st = useGameStore.getState();
  if (tickAssault({ world: st.destination, x: playerState.x, z: playerState.z }, dt) !== null) {
    lastHp.clear();
    return;
  }
  const site = stormable(st);
  if (!site || majorEventOn()) {
    lastHp.clear();
    return;
  }
  const struck = struckNow(site.destination);
  const fire = campPoint(site, CAMP_FIRE);
  const d = Math.hypot(playerState.x - fire.x, playerState.z - fire.z);
  if (d > STORM_RADIUS || (d > STORM_REACH && !struck)) return;
  stormHideout(site.destination);
}

/** the camp's parts the player can set alight now, for findTarget: the assault under way at his destination in its torch
 *  phase, each part not yet alight — where it stands, at its ground */
export function torchParts(destination: string | null): { id: string; name: string; x: number; z: number; y: number }[] {
  if (!destination || campBurn.site !== destination || assaultPhase() !== 'torch') return [];
  const site = HIDEOUT_AT[destination];
  return CAMP_PARTS.filter((p) => campBurn.parts[p.id] === undefined).map((p) => ({ id: p.id, name: p.name, ...campPoint(site, p.at), y: site.groundY }));
}

/** the player's E held at a part of the camp (performAction's torch): it is set alight */
export function setAlight(id: string): void {
  const part = torchParts(campBurn.site).find((p) => p.id === id);
  if (!part) return;
  campBurn.parts[id] = BURN_SECONDS;
  audio.playAt('flame', part.x, part.z, 0.9);
}

/** what the HUD says (components/hud/eventWords.ts) of the assault under way at `destination`: the phase's task, and whose
 *  camp it is and how far on that is — null with none under way there */
export function assaultWords(destination: string | null): AssaultWords | null {
  const a = assaultState.on;
  if (!a || a.world !== destination) return null;
  const site = HIDEOUT_AT[a.id];
  if (!site) return null;
  const whose = `${capital(site.band)}' ${placeOf(site)}`;
  const phase = assaultPhase();
  const standing = bandMen(a.id).filter(inFight).length;
  // G-16b · the sentries still to fall are its men on the ground, as the phase counts them: not its walls' crossbowmen
  if (phase === 'sentries') return { title: 'Defeat their guards', words: `${whose}: ${counted(bandMen(a.id).filter(onGround).length, 'guard')} left` };
  if (phase === 'waves') {
    const { run, sizes } = a.phases[assaultState.phase] as ReturnType<typeof wavesPhase>;
    const waves = sizes.length;
    return { title: 'Fight off the rest of them', words: `${whose}: wave ${Math.min(run.wave + 1, waves)} of ${waves}, ${standing ? `${counted(standing, 'foe')} here now` : 'more are coming'}` };
  }
  const alight = CAMP_PARTS.filter((p) => campBurn.parts[p.id] !== undefined).length;
  return {
    title: 'Burn down their camp',
    words: `${whose}: ${alight < CAMP_PARTS.length ? `${alight} of ${CAMP_PARTS.length} set on fire. Hold {interact} at each tent, at the stores and at the barrels` : 'everything is on fire'}`,
    share: alight / CAMP_PARTS.length,
  };
}

// test hook (window.__kkassault): the assault under way and its phase, the camp's fire and what of it can be set alight,
// and a storm begun by hand
exposeDebug('__kkassault', { state: assaultState, phase: assaultPhase, camp: campBurn, torch: torchParts, storm: stormHideout });
