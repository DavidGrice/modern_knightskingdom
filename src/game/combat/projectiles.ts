'use client';
// Shots that can be seen in flight: the player's bolts and arrows, and a caster's spell. Loosed here, and flown on a step
// at a time (stepBolt) until they meet a wall, the ground, somebody, or the raiders' ram or ladder. (A crossbow or a bow in
// anybody else's hands hits at once, with nothing in the air: enemyAi/blows.ts, components/world/Defenders.tsx.)
import { create } from 'zustand';
import type { Object3D } from 'three';
import { audio } from '@/lib/audio';
import { useGameStore } from '../store/gameStore';
import { playerState } from '../playerState';
import { eyeHeight } from '../riding';
import { hitTestCharacter, standingY, PART_DAMAGE, PART_LABEL, type PartHit } from '../hitbox';
import { firstInTheWay, GROUND_LOS_Y } from '../navgrid';
import { groundYIn } from '../ground';
import { emitSound, SOUND_LOUDNESS } from '@/ai/perception/sounds';
import { enemyBeliefId } from '@/ai/perception/Belief';
import { PERK_FX } from '../data/effects';
import type { Design } from '../crafting/designs';
import type { Numbers } from '../crafting/numbers';
import { inHand } from '../crafting/pieces';
import { combatState, onBattlement } from './state';
import { marks } from './marks';
import { foesIn, type EnemyData } from './enemyStore';
import { damagePlayer } from './playerDamage';
import { resolveEnemyKill } from './kill';
import { bite, leapOn, refresh, type Bite } from './bite';
import { numbersInHand } from './readied';
import { hitRaiderProp, RAIDER_PROPS } from './structures';
import { gameClock } from '../clock';
import { flash } from '../flashes';

interface Vec { x: number; y: number; z: number }

export interface Bolt {
  id: number;
  kind: 'bolt' | 'arrow' | 'spell';
  /** the world it was loosed in (null: home): it hits nobody anywhere else, and is gone when the player leaves */
  world: string | null;
  pos: Vec;
  vel: Vec;
  age: number;
  damage: number;
  /** what of the player's own weapon goes with it */
  weapon?: Bite & Pick<Numbers, 'heal'>;
  /** what that has its head made of, for those who draw it */
  made?: Pick<Design, 'metal' | 'grip' | 'element'>;
  /** loosed at the player: it hits him and nobody else */
  hostile?: boolean;
  /** the age at which it stuck fast: in a wall, in the ground, or in somebody */
  stuckAt?: number;
  /** in whom it stuck: the spot and the way it points, in the frame of the joint that part of him hangs from (hitbox.ts),
   *  so that it goes with him, and flies off with that piece of him when he falls apart */
  stuck?: { mobId: number; joint: Object3D; at: Vec; way: Vec };
}

let boltSeq = 1;

interface BoltStore {
  bolts: Bolt[];
  add: (b: Bolt) => void;
  remove: (id: number) => void;
}

export const useBoltStore = create<BoltStore>((set, get) => ({
  bolts: [],
  add: (b) => set({ bolts: [...get().bolts, b] }),
  remove: (id) => set({ bolts: get().bolts.filter((x) => x.id !== id) }),
}));

/** the player's own shots that are on their way, for whoever has no hit boxes to be asked about: a dragon overhead */
export const playersShots = (): Bolt[] => useBoltStore.getState().bolts.filter((b) => !b.hostile && b.stuckAt === undefined);

/** how far under their eyes a shot leaves the player's hands (metres) */
const UNDER_THE_EYES = 0.15;

/** loose a shot the way the player looks */
function loose(kind: 'bolt' | 'arrow', speed: number, damage: number, weapon: Numbers): void {
  const st = useGameStore.getState();
  const { x, y, z, yaw, pitch } = playerState;
  const level = Math.cos(pitch);
  const way = { x: -Math.sin(yaw) * level, y: Math.sin(pitch), z: -Math.cos(yaw) * level };
  useBoltStore.getState().add({
    id: boltSeq++,
    kind,
    world: st.destination ?? null,
    pos: { x: x + way.x * 0.6, y: y + eyeHeight() - UNDER_THE_EYES + way.y * 0.6, z: z + way.z * 0.6 },
    vel: { x: way.x * speed, y: way.y * speed, z: way.z * speed },
    age: 0,
    weapon,
    made: inHand(st.pieces, kind === 'bolt' ? 'crossbow' : 'longbow') ?? undefined,
    damage: damage * (onBattlement() ? 1.25 : 1) * (st.perks.includes('quick_draw') ? PERK_FX.quick_draw.rangedTimes : 1),
  });
  combatState.attackAt = gameClock.now();
}

/** Shoot the crossbow, for one bolt. */
export function fireBolt(): boolean {
  const st = useGameStore.getState();
  const crossbow = numbersInHand('crossbow');
  if (!crossbow) return false;
  if ((st.inventory.bolt ?? 0) < 1) {
    st.notify('You have no bolts left. Make more at the workbench.');
    audio.play('brick_collide', 0.4);
    return false;
  }
  st.addItems({ bolt: -1 });
  loose('bolt', 30, crossbow.dmg, crossbow);
  audio.play('crossbow', 0.8);
  return true;
}

/** min fraction of a full draw needed for the longbow to loose at all */
export const MIN_DRAW = 0.18;

/** seconds of holding LMB for a 100%-power longbow draw */
const FULL_DRAW_TIME = 1.1;

/** how far the longbow is drawn now, 0 to 1 */
export const bowDrawn = (): number =>
  combatState.drawStart > 0 ? Math.min(1, (gameClock.now() - combatState.drawStart) / (FULL_DRAW_TIME * 1000)) : 0;

/** Loose the longbow, for one arrow: `power`, 0 to 1, is how far it was drawn, and an arrow flies the faster and hits the
 *  harder for it (data/ranged.ts). False, and no arrow spent, when it was let go too early. */
export function fireArrow(power: number): boolean {
  const st = useGameStore.getState();
  const longbow = numbersInHand('longbow');
  if (!longbow) return false;
  if (power < MIN_DRAW) return false;
  if ((st.inventory.arrow ?? 0) < 1) {
    st.notify('You have no arrows left. Make more at the workbench.');
    audio.play('brick_collide', 0.4);
    return false;
  }
  st.addItems({ arrow: -1 });
  loose('arrow', 26 + power * 20, longbow.snap + power * (longbow.dmg - longbow.snap), longbow);
  audio.play('longbow', 0.85);
  return true;
}

/** A caster's spell, from his chest at the player's: a shot like any other but for its looks (components/combat/Bolts.tsx),
 *  which can be seen coming and stepped out of the way of. How much it hurts is the caster's to say (enemyAi/blows.ts). */
export function fireSpellBolt(e: EnemyData, damage: number): void {
  const pos = { x: e.mob.x, y: standingY(e.mob) + GROUND_LOS_Y, z: e.mob.z };
  const dx = playerState.x - pos.x, dy = playerState.y + GROUND_LOS_Y - pos.y, dz = playerState.z - pos.z;
  const speed = 22 / (Math.hypot(dx, dy, dz) || 1);
  useBoltStore.getState().add({
    id: boltSeq++,
    kind: 'spell',
    world: e.world,
    hostile: true,
    pos,
    vel: { x: dx * speed, y: dy * speed, z: dz * speed },
    age: 0,
    damage,
  });
  // (there is no sound of a spell among the original's: this is the nearest to one)
  audio.play('lightning', 0.5);
}

// ---- in flight ----

/** how fast a shaft falls away from the line it was loosed on (m/s, every second), and after how long in the air it is
 *  lost. (A spell weighs nothing. It fell as a shaft does once, and from 12 m and more, with a caster's reach at 16, it
 *  went into the ground before the feet of a player who only stood there.) */
const DROP = 4.5;
const LONGEST_FLIGHT = 3;
/** how long a shaft stays stuck in a wall, or in the ground (seconds) */
const STAYS_STUCK = 8;
/** how near to the player's chest a shot at him has to come: he has no hit boxes, as the foes have */
const PLAYER_GIRTH = 0.6;

/** whether the way from a to b comes within `r` of c */
function passesWithin(a: Vec, b: Vec, c: Vec, r: number): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const along = ((c.x - a.x) * dx + (c.y - a.y) * dy + (c.z - a.z) * dz) / (dx * dx + dy * dy + dz * dz || 1);
  const t = Math.max(0, Math.min(1, along));
  return (a.x + dx * t - c.x) ** 2 + (a.y + dy * t - c.y) ** 2 + (a.z + dz * t - c.z) ** 2 < r * r;
}

/** whether the shot hits the player on its way to `to` */
function strikesPlayer(b: Bolt, to: Vec): boolean {
  const { x, y, z } = playerState;
  if (!passesWithin(b.pos, to, { x, y: y + GROUND_LOS_Y, z }, PLAYER_GIRTH)) return false;
  if (b.kind === 'spell') flash('spell', b.pos, b.world);
  damagePlayer(b.damage, b.kind === 'spell' ? { spell: true } : { arrow: true });
  audio.play('thud', 0.6);
  return true;
}

/** Whether the shot hits a foe on its way to `to`: the first of them it meets, and that part of him (hitbox.ts), for a head
 *  is worth more than a shin. It stays in him. */
function strikesFoe(b: Bolt, to: Vec): boolean {
  let e: EnemyData | null = null, hit: PartHit | null = null;
  for (const foe of foesIn(b.world)) {
    // (a duel with Storm is settled sword to sword, not from afar)
    if (foe.mob.state === 'dying' || foe.kind === 'storm') continue;
    const met = hitTestCharacter(String(foe.id), b.pos, to);
    if (met && (!hit || met.t < hit.t)) [e, hit] = [foe, met];
  }
  if (!e || !hit) return false;
  const { x, z } = e.mob;
  const leap = bite(e, b.damage * PART_DAMAGE[hit.part], b.weapon ?? null, 'ranged');
  if (b.weapon) refresh(b.weapon);
  audio.play('thud', 0.7);
  // whoever is near hears him struck: less far off than a fight, but it gives him away
  emitSound(x, z, SOUND_LOUDNESS.boltHit, 'combat', enemyBeliefId(e.id), e.world);
  b.stuckAt = b.age;
  b.stuck = { mobId: e.id, joint: hit.joint, at: hit.at, way: hit.way };
  if (hit.part === 'head' && e.hp > 0) {
    useGameStore.getState().notify(`${PART_LABEL[hit.part]} shot! It does ${PART_DAMAGE[hit.part]}× the damage.`);
  }
  if (e.hp <= 0) resolveEnemyKill(e, { by: 'ranged' });
  if (leap) leapOn(leap);
  return true;
}

/** whether the shot hits the raiders' ram, or their ladder, on its way to `to` */
function strikesRaiderProp(b: Bolt, to: Vec): boolean {
  for (const prop of RAIDER_PROPS) {
    const { active, wrecked, x, z } = prop.state;
    if (!active || wrecked || !passesWithin(b.pos, to, { x, y: prop.midY, z }, prop.radius)) continue;
    hitRaiderProp(prop, b.damage);
    audio.play('thud', 0.7);
    return true;
  }
  return false;
}

/** whether it hits a mark that is set up for it (marks.ts) */
function strikesMark(b: Bolt, to: Vec): boolean {
  const mark = [...marks].find(({ world, r, ...at }) => world === b.world && passesWithin(b.pos, to, at, r));
  if (!mark) return false;
  audio.play('thud', 0.7);
  mark.hit();
  return true;
}

/** fly one shot on by `dt` seconds; true when there is no more of it */
export function stepBolt(b: Bolt, dt: number): boolean {
  // left behind with the world it was loosed in, still in the air or in the man it struck: he stands on there out of
  // play, at a spot the next world has as well, and his shaft hung in the air over it
  if (b.world !== (useGameStore.getState().destination ?? null)) return true;
  b.age += dt;
  if (b.stuck) {
    const { mobId } = b.stuck;
    return !foesIn(b.world).some((e) => e.id === mobId);
  }
  if (b.stuckAt !== undefined) return b.age > b.stuckAt + STAYS_STUCK;
  if (b.age > LONGEST_FLIGHT) return true;

  const { pos, vel } = b;
  if (b.kind !== 'spell') vel.y -= DROP * dt;
  const to = { x: pos.x + vel.x * dt, y: pos.y + vel.y * dt, z: pos.z + vel.z * dt };
  // The first wall on this step, or the ground, ends it there. Whoever stands before that is hit: the wall that a raider was
  // battering kept the shots at him off once, whenever a step went as far as both.
  const end = firstInTheWay(pos.x, pos.y, pos.z, to.x, to.y, to.z, b.world);
  if (end !== null) {
    to.x = pos.x + (to.x - pos.x) * end;
    to.y = pos.y + (to.y - pos.y) * end;
    to.z = pos.z + (to.z - pos.z) * end;
  }
  if (b.hostile) {
    if (strikesPlayer(b, to)) return true;
  } else {
    if (strikesFoe(b, to)) return false;
    if (strikesMark(b, to)) return true;
    if (strikesRaiderProp(b, to)) return true; // (no shaft stays in those: they roll on, and fall to pieces)
  }
  Object.assign(pos, to);
  if (end === null) return false;
  // stone answers, the ground under one's feet does not
  if (Math.abs(to.y - groundYIn(b.world, to.x, to.z)) > 0.05) audio.playAt('brick_collide', to.x, to.z, 0.5);
  if (b.kind === 'spell') flash('spell', to, b.world);
  b.stuckAt = b.age;
  return b.kind === 'spell'; // (it breaks on what it meets)
}
