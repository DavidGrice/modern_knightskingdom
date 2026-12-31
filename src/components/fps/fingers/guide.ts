// What the player does, of what their fingers hold and have tapped: once a frame, after the fingers have been read and before
// anybody moves. It never moves or strikes itself. It pushes the stick for them (touchState.led), holds the button that a thumb
// would hold (`attack`, `interact`, `block`) and turns the view, so that walls, stairs, stamina and blows are for everybody
// the same, whatever they play with.
//
//   One button: the large button does what fits (main.ts), and is held to it until it is lifted, so that a held chop never
//   becomes a blow. A foe is turned to while it is held, and the view comes round behind whoever walks.
//   Two thumbs: every button does what it says, and nothing helps.
//   Tap to go: one goes where was tapped, by the way the game's own people would go (nav/steering.ts), and does there what
//   there is to do, or fights whom one has tapped until he is down. Where there is no such way (in the saddle, in a room, up on a wall, in the
//   arena, at an engine) one has the stick and the large button instead.
//
// No help turns the view against a finger that is turning it.
import type * as THREE from 'three';
import { activeRanged, bowDrawn, combatState, foesIn, type EnemyData } from '@/game/combat';
import { stillStands } from '@/game/combat/knockdown';
import { crewState } from '@/game/crew';
import { standingY } from '@/game/hitbox';
import { found } from '@/game/interaction/found';
import { headFor, type NavAgent } from '@/game/navgrid';
import { overGround, playerState } from '@/game/playerState';
import { eyeHeight, ridingState } from '@/game/riding';
import type { GameState } from '@/game/store/gameStore';
import { joustNow } from '@/game/tilt/now';
import type { TouchLayout } from '@/game/touch/layouts';
import { touchState, type Tapped } from '@/game/touchInput';
import { wrapAngle } from '@/lib/math';
import { clampPitch } from '../input/look';
import { CHEST, farOf, foeMeant, inSightOf, nearestFoe, reachOf, yawTo } from './foes';
import { mainDoes, type MainDoes } from './main';
import { tapped, whereNow } from './tapped';

/** so long after a finger has turned the view it stays as it is (seconds): against the help with a blow, and against the view
 *  that comes round behind them */
const TURNING = 0.25, TURNED = 1.3;
/** how fast the view comes round to a foe, and behind whoever walks (a second) */
const TO_A_FOE = 9, BEHIND = 1.5;
/** a blow lands on whoever is so far to the side at the most (radians) */
const TURNED_TO = 0.7;
/** whoever has gone so far from what they had chosen has forgotten it (metres) */
const FORGOTTEN = 11;
/** a foe within this has one's guard up against him, and has the button for that shown (metres) */
export const FOE_NEAR = 10;
/** higher than this over the ground they have climbed something, and no way is known there */
const UP = 1.6;

/** Tap to go: how near one comes to a spot, and to what one is to use (metres) */
const THERE = 0.6, TO_USE = 2.4;
/** whoever gets no farther for so long gives up (seconds), and so long is a quarter of a metre given */
const STUCK = 0.7, A_WAY = 0.25;
/** no way takes so long without bringing one nearer (seconds) */
const LOST = 12;
/** farther than this they run, as long as they have the breath: from so much stamina down to so much */
const RUNS_FROM = 9, BREATH = 55, SPENT = 15;
/** so near one goes for a shot (metres), and a blow is struck from so much of its reach */
const SHOOTS_FROM = 22, STRIKES_FROM = 0.85;
/** the bow is let go when it is drawn so far; between two pulls of a trigger or two blows the button is up for a moment (seconds) */
const DRAWN = 0.97, UP_FOR = 0.12;
/** what never ends by itself is done once */
const ONCE: ReadonlySet<string> = new Set(['quintain', 'draw_water']);
/** what is offered for a moment and then another way (a fish that has to bite first) is waited for (seconds) */
const WAITS = 1.2;
/** struck while they do nothing about it, they strike back at whoever is so near (metres) */
const STRIKES_BACK = 5;

const DROP = 4.5, ARROW = 46, BOLT = 30;

interface Way { it: Tapped; world: string | null; walker: NavAgent; still: number; x: number; z: number; near: number; since: number; begun: number; other: number }

let does: MainDoes['act'] | null = null, guarded = false, way: Way | null = null, up = 0, runs = false, hp = Infinity;

/** nothing is held any more, and nobody goes anywhere (a window opened, the layout was changed) */
export function dropGuide(): void {
  does = null;
  guarded = false;
  way = null;
  runs = false;
  hp = Infinity;
}

/** whether no way is known where they are, so that they have the stick, whatever they play with */
export const goesByStick = (st: Pick<GameState, 'interior' | 'destination'>): boolean => (
  ridingState.active || !!crewState.engineId || !!joustNow() || !!st.interior || st.destination === 'arena' || overGround() > UP
);

export interface GuideCtx {
  camera: THREE.Camera;
  /** the picture of the world on the screen, in pixels */
  size: { width: number; height: number };
  yaw: { current: number };
  pitch: { current: number };
  layout: TouchLayout;
}

export function guide(ctx: GuideCtx, st: GameState, dt: number): void {
  if (!touchState.active) return;
  const { layout, camera, size } = ctx, byStick = layout !== 'tap' || goesByStick(st);
  const where = touchState.tap;
  touchState.tap = null;
  if (where && layout !== 'two') {
    const it = tapped(camera, where, size, st);
    if (!byStick) setOut(it, st);
    // (tapped again it is let go of, as is whatever was chosen by a tap on the open ground)
    else touchState.picked = it && (it.foe !== undefined || it.what) && !isSame(it, touchState.picked) ? it : null;
  }
  if (touchState.roll) roll();
  touchState.roll = false;
  if (layout === 'two') touchState.picked = touchState.led = null;
  else if (byStick) byButtons(ctx, st, dt);
  else byTaps(ctx, st, dt);
  hp = combatState.hp;
  point(camera, size, st);
}

const isSame = (a: Tapped, b: Tapped | null): boolean => !!b && a.foe === b.foe && a.who === b.who && a.what?.id === b.what?.id;
const goes = (): boolean => !!(touchState.moveX || touchState.moveY || touchState.led);
const foeOf = ({ foe }: Tapped, st: GameState): EnemyData | null => foesIn(st.destination ?? null).find((e) => e.id === foe && stillStands(e)) ?? null;

function roll(): void {
  if (!ridingState.active && !crewState.engineId) combatState.dodgeQueued = true;
}

/** The guard: the shield is up as long as it is held, or with a bow one aims. Pressed as they walk it is a roll as well (but with
 *  a bow, or nobody could aim as they go). */
function guard(): void {
  touchState.block = touchState.guard;
  if (touchState.guard && !guarded && goes() && !activeRanged()) roll();
  guarded = touchState.guard;
}

/** turns the view to a spot, and its height if that matters; `ease`, how fast */
function face({ yaw, pitch }: GuideCtx, at: Tapped['at'], dt: number, height: boolean, lift = 0): number {
  const to = wrapAngle(yawTo(at.x, at.z) - yaw.current);
  if (touchState.rested < TURNING) return Math.abs(to);
  const share = Math.min(1, dt * TO_A_FOE);
  yaw.current += to * share;
  if (height) {
    const level = Math.hypot(at.x - playerState.x, at.z - playerState.z), up = at.y + lift - (playerState.y + eyeHeight());
    pitch.current += (clampPitch(Math.atan2(up, Math.max(level, 0.4))) - pitch.current) * share;
  }
  return Math.abs(to) * (1 - share);
}

/** turns to a foe, and to where a shot at him has to go: it falls on its way */
function faceFoe(ctx: GuideCtx, e: EnemyData, dt: number): number {
  const bow = activeRanged(), far = farOf(e), fast = bow === 'longbow' ? ARROW : BOLT;
  return face(ctx, { x: e.mob.x, y: standingY(e.mob) + CHEST, z: e.mob.z }, dt, !!bow, bow ? (DROP * (far / fast) ** 2) / 2 : 0);
}

// ---------- One button ----------

function byButtons(ctx: GuideCtx, st: GameState, dt: number): void {
  const world = st.destination ?? null, { picked } = touchState;
  touchState.led = null;
  way = null;
  const at = picked && whereNow(picked, st), chosen = picked && foeOf(picked, st);
  if (picked && (!at || Math.hypot(at.x - playerState.x, at.z - playerState.z) > FORGOTTEN + (chosen && activeRanged() ? 30 : 0) || (picked.foe !== undefined && !chosen))) touchState.picked = null;
  else if (picked && at) picked.at = at;
  // (what it does is settled as the thumb comes down)
  if (!touchState.main) does = null;
  else does ??= chosen ? 'attack' : mainDoes(st).act;
  touchState.interact = does === 'interact';
  guard();
  touchState.attack = does === 'attack';
  if (crewState.engineId || joustNow()) return; // (there one aims oneself)
  const works = does === 'attack' && !chosen && !foeMeant(world);
  const foe = does === 'attack' && !works ? chosen ?? foeMeant(world) : touchState.guard ? chosen ?? nearestFoe(world, FOE_NEAR) : null;
  // (a blow falls where they look: it waits for them to have turned that far, unless a finger holds the view)
  if (foe) touchState.attack = faceFoe(ctx, foe, dt) < TURNED_TO || touchState.rested < TURNING ? touchState.attack : false;
  else if (touchState.main && touchState.picked?.what) face(ctx, touchState.picked.at, dt, true);
  else if (touchState.rested > TURNED) ctx.yaw.current -= Math.sin(Math.atan2(touchState.moveX, -touchState.moveY)) * Math.hypot(touchState.moveX, touchState.moveY) * BEHIND * dt;
}

// ---------- Tap to go ----------

function setOut(it: Tapped | null, st: GameState): void {
  touchState.picked = it;
  stop();
  if (it) way = { it, world: st.destination ?? null, walker: { x: 0, z: 0, region: st.destination ?? null, id: 'you' }, still: 0, x: Infinity, z: Infinity, near: Infinity, since: 0, begun: 0, other: 0 };
}

function stop(): void {
  way = null;
  runs = false;
  touchState.led = null;
  touchState.attack = touchState.interact = touchState.sprint = false;
}
function giveUp(): void {
  stop();
  touchState.picked = null;
}

function byTaps(ctx: GuideCtx, st: GameState, dt: number): void {
  const world = st.destination ?? null;
  touchState.moveX = touchState.moveY = 0;
  if (way && way.world !== world) giveUp();
  if (combatState.hp < hp && (!way || way.it.foe === undefined) && !touchState.led) {
    const them = nearestFoe(world, STRIKES_BACK);
    if (them) setOut({ at: { x: them.mob.x, y: standingY(them.mob) + CHEST, z: them.mob.z }, to: them.mob, foe: them.id }, st);
  }
  guard();
  if (touchState.guard) { // (behind the shield nobody goes on or strikes; let go of, all goes on as it was)
    const them = nearestFoe(world, FOE_NEAR);
    touchState.led = null;
    touchState.attack = touchState.interact = touchState.sprint = false;
    if (them) faceFoe(ctx, them, dt);
    return;
  }
  if (!way) return;
  const at = whereNow(way.it, st);
  if (!at) return giveUp();
  way.it.at = at;
  if (way.it.foe !== undefined) fight(ctx, way, st, dt);
  else goAndDo(ctx, way, dt);
}

/** Goes on towards a spot. Whether they still get anywhere. */
function goOn(ctx: GuideCtx, go: Way, { x, z }: { x: number; z: number }, dt: number): boolean {
  const { walker } = go;
  walker.x = playerState.x;
  walker.z = playerState.z;
  const { nx, nz, dist } = headFor(walker, x, z, dt), turn = ctx.yaw.current, cos = Math.cos(turn), sin = Math.sin(turn);
  touchState.led = { x: nx * cos - nz * sin, y: nx * sin + nz * cos };
  runs = dist > RUNS_FROM && combatState.stamina > (runs ? SPENT : BREATH);
  touchState.sprint = runs;
  if (touchState.rested > TURNED) {
    const share = Math.min(1, dt * 3);
    ctx.yaw.current += wrapAngle(Math.atan2(-nx, -nz) - turn) * share;
    ctx.pitch.current += (-0.12 - ctx.pitch.current) * share; // (they have looked down at what they did last)
  }
  if (Math.hypot(playerState.x - go.x, playerState.z - go.z) > A_WAY) Object.assign(go, { x: playerState.x, z: playerState.z, still: 0 });
  else go.still += dt;
  if (dist < go.near - A_WAY) Object.assign(go, { near: dist, since: 0 });
  else go.since += dt;
  return go.still < STUCK && go.since < LOST;
}

function goAndDo(ctx: GuideCtx, go: Way, dt: number): void {
  const { it } = go, { target } = found, far = Math.hypot(it.at.x - playerState.x, it.at.z - playerState.z);
  const to = it.who ? it.at : it.to, there = Math.hypot(to.x - playerState.x, to.z - playerState.z) <= THERE;
  const isIt = !!it.what && target?.id === it.what.id && target.kind === it.what.kind;
  if (go.begun || (it.what && (there || (isIt && far <= TO_USE)))) {
    touchState.led = null;
    touchState.sprint = false;
    face(ctx, it.at, dt, true);
    // it is done until it is used up: until something else is there, or it cannot be done any more
    go.other = isIt && (target.actionable || target.kind === 'fishing') ? 0 : go.other + dt;
    touchState.interact = isIt && target.actionable;
    if (touchState.interact) go.begun += dt;
    const once = isIt && (target.duration === 0 || ONCE.has(target.kind));
    if (go.other > (go.begun ? UP_FOR * 3 : WAITS) || (once && go.begun > target.duration + UP_FOR)) giveUp();
    return;
  }
  if (there || !goOn(ctx, go, to, dt)) {
    // (somebody stopped by a trunk or a wall is where they wanted to be, if it can be used from there)
    if (it.what && isIt) go.begun = dt;
    else giveUp();
  }
}

function fight(ctx: GuideCtx, go: Way, st: GameState, dt: number): void {
  const them = foeOf(go.it, st), bow = activeRanged(), world = st.destination ?? null;
  // (beaten, fallen or fled; and who has nothing to shoot with is told so once)
  if (!them || (bow && (st.inventory[bow === 'longbow' ? 'arrow' : 'bolt'] ?? 0) < 1 && go.begun > 1)) return giveUp();
  const far = farOf(them), near = bow ? far <= SHOOTS_FROM && inSightOf(them, world) : far <= reachOf() * STRIKES_FROM;
  up -= dt;
  if (!near) {
    touchState.attack = false;
    if (!goOn(ctx, go, them.mob, dt)) giveUp();
    return;
  }
  Object.assign(go, { still: 0, near: Infinity, since: 0, begun: go.begun + dt });
  touchState.led = null;
  touchState.sprint = false;
  const off = faceFoe(ctx, them, dt);
  if (touchState.attack ? (bow === 'longbow' ? bowDrawn() >= DRAWN : up <= 0) : up <= 0 && off < 0.35) {
    touchState.attack = !touchState.attack;
    up = UP_FOR;
  }
}

/** where the chosen one is on the screen */
function point(camera: THREE.Camera, { width, height }: GuideCtx['size'], st: GameState): void {
  const { mark, picked } = touchState, at = picked && whereNow(picked, st);
  mark.vis = false;
  if (!at) return;
  const spot = camera.position.clone().set(at.x, at.y, at.z).project(camera);
  Object.assign(mark, { x: ((spot.x + 1) * width) / 2, y: ((1 - spot.y) * height) / 2, vis: spot.z < 1, foe: picked.foe !== undefined });
}
