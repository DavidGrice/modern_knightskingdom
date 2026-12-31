// What a finger has tapped in the world: whoever or whatever is nearest to it on the screen, or else the spot of ground, or of
// a wall, that lies under it. A fingertip covers as much as a small tree at thirty metres, so nothing is looked for by less
// than a fingertip's breadth.
//
// What can be done there is not told by a list of its own: the game is asked what it would offer to somebody who stood there and
// looked at it (interaction/findTarget.ts), and that is what they will be offered once they have come.
import * as THREE from 'three';
import { foesIn } from '@/game/combat';
import { EYE_HEIGHT, POND } from '@/game/data/world';
import { groundOnTheWay, groundYIn } from '@/game/ground';
import { headY, standingY } from '@/game/hitbox';
import { findTarget } from '@/game/interaction/findTarget';
import type { Target } from '@/game/interaction/types';
import { playerState } from '@/game/playerState';
import { horseOnOffer, horses } from '@/game/riding';
import { firstMet } from '@/game/solidGeometry';
import { solidsHere } from '@/game/solids';
import type { GameState } from '@/game/store/gameStore';
import type { Aimable } from '@/game/targeting';
import type { Tapped } from '@/game/touchInput';
import { peopleHere } from '../aimReadout';
import { CHEST, inSightOf } from './foes';

/** half as wide as a fingertip (pixels) */
const FINGERTIP = 24;
/** how far off something can be tapped (metres) */
const FAR = 90;
/** so far before a thing one stands to use it, and so near to the finger it has to be if it is meant (metres): on open
 *  ground, and on a wall, whose middle is farther in */
const BEFORE = 1.4, BEFORE_WATER = 0.7, MEANT = 1.5, MEANT_OF_A_WALL = 3.6;
/** how high a tree and the other things that are gathered are looked for, over the ground */
const TALL_AS: Record<string, number> = { tree: 2.6, rock: 0.9, herb: 0.5, fishing: 0.4 };

const probe = new THREE.PerspectiveCamera(), from = new THREE.Vector3(), way = new THREE.Vector3(), point = new THREE.Vector3();

interface Post { x: number; z: number; low: number; high: number }
type Shown = Tapped & { post: Post };

/** where a tapped thing stands now: somebody who walks is not where he was */
export function whereNow(it: Tapped, st: GameState): Tapped['at'] | null {
  if (it.foe !== undefined) {
    const e = foesIn(st.destination ?? null).find(({ id }) => id === it.foe);
    return e ? { x: e.mob.x, y: standingY(e.mob) + CHEST, z: e.mob.z } : null;
  }
  if (!it.who) return it.at;
  const them = peopleHere(st).find(({ key }) => key === it.who);
  return them ? { x: them.x, y: them.feet + CHEST, z: them.z } : null;
}

/** everybody and everything that has a figure of its own, as an upright post */
function* posts(st: GameState): Generator<Shown> {
  const world = st.destination ?? null;
  for (const e of foesIn(world)) {
    if (e.mob.state === 'dying' || !inSightOf(e, world)) continue;
    const at = { x: e.mob.x, y: standingY(e.mob) + CHEST, z: e.mob.z };
    yield { at, to: at, foe: e.id, post: { ...at, low: standingY(e.mob), high: headY(e) } };
  }
  for (const one of peopleHere(st)) {
    if (one.standing === 'hostile') continue;
    const at = { x: one.x, y: one.feet + CHEST, z: one.z };
    yield { at, to: at, who: one.key, what: { id: idOf(one), kind: one.kind }, post: { ...at, low: one.feet, high: one.height } };
  }
  for (const { x, z, id, kind, respawnAt } of world ? [] : st.nodes) {
    // (the pond is fished from its edge: that is for the ground under the finger to say)
    if (respawnAt !== null || kind === 'fishing' || Math.hypot(x - playerState.x, z - playerState.z) > FAR) continue;
    const low = groundYIn(world, x, z);
    yield { at: { x, y: kind === 'tree' ? 1.2 : 0.8, z }, to: { x, z }, what: { id, kind }, post: { x, z, low, high: low + TALL_AS[kind] } };
  }
  for (const h of Object.values(horses)) {
    if (!horseOnOffer(h, st.destination)) continue;
    const low = h.y || groundYIn(world, h.x, h.z);
    yield { at: { x: h.x, y: low + 1.1, z: h.z }, to: h, what: { id: h.id, kind: 'horse' }, post: { x: h.x, z: h.z, low, high: low + 1.8 } };
  }
}
/** (they are looked at as `villager:v3`, and talked to as `v3`) */
const idOf = ({ key }: Aimable): string => key.slice(key.indexOf(':') + 1);

/** Whether what the game would offer there is what was meant: something that can be done, and not all the while, and that is
 *  where the finger was. */
const isMeant = (t: Target | null, { x, z }: { x: number; z: number }, near: number): t is Target => (
  !!t && t.actionable && !t.aside && !!t.at && Math.hypot(t.at.x - x, t.at.z - z) <= near
);

/** What is at the spot (x, y) of a screen of so many pixels, seen by `camera`; null: the sky. (The camera as it was when the
 *  last picture was drawn, which is the one that was tapped: its matrices are that, whatever has been done to it since.) */
export function tapped(camera: THREE.Camera, { x, y }: { x: number; y: number }, { width, height }: { width: number; height: number }, st: GameState): Tapped | null {
  const onScreen = (px: number, py: number, pz: number) => {
    point.set(px, py, pz).project(camera);
    return point.z < 1 && point.z > -1 ? { x: ((point.x + 1) * width) / 2, y: ((1 - point.y) * height) / 2 } : null;
  };
  // how far along the line under the finger the ground is, or a wall
  from.setFromMatrixPosition(camera.matrixWorld);
  way.set((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(camera).sub(from).setLength(FAR);
  const world = st.destination ?? null;
  const wall = firstMet(solidsHere(st), from.x, from.y, from.z, way.x, way.y, way.z);
  const ground = groundOnTheWay(world, from.x, from.y, from.z, from.x + way.x, from.y + way.y, from.z + way.z) ?? Infinity;
  const met = Math.min(wall, ground);

  let best: Shown | null = null, nearest = 1;
  for (const one of posts(st)) {
    const { post } = one, foot = onScreen(post.x, post.low, post.z), head = onScreen(post.x, post.high, post.z);
    if (!foot || !head) continue;
    // (what stands behind a wall is not there to be tapped)
    if (Math.hypot(post.x - from.x, post.high - from.y, post.z - from.z) > wall * FAR + 2) continue;
    const long = Math.hypot(head.x - foot.x, head.y - foot.y) || 1;
    const along = Math.max(0, Math.min(1, ((x - foot.x) * (head.x - foot.x) + (y - foot.y) * (head.y - foot.y)) / long ** 2));
    const off = Math.hypot(foot.x + (head.x - foot.x) * along - x, foot.y + (head.y - foot.y) * along - y) / Math.max(FINGERTIP, long * 0.3);
    if (off < nearest) {
      nearest = off;
      best = one;
    }
  }
  if (best) {
    const { post: _, ...it } = best;
    return it;
  }
  if (met === Infinity) return null;

  const at = { x: from.x + way.x * met, y: from.y + way.y * met, z: from.z + way.z * met };
  // (the pond is fished from its edge, wherever on the water one taps: from where it is nearest to them)
  const wet = !world && Math.hypot(at.x - POND.x, at.z - POND.z) < POND.radius + 0.6;
  if (wet) {
    const out = Math.hypot(playerState.x - POND.x, playerState.z - POND.z) || 1;
    Object.assign(at, { x: POND.x + ((playerState.x - POND.x) / out) * POND.radius, y: 0.9, z: POND.z + ((playerState.z - POND.z) / out) * POND.radius });
  }
  const dx = playerState.x - at.x, dz = playerState.z - at.z, far = Math.hypot(dx, dz) || 1, before = Math.min(wet ? BEFORE_WATER : BEFORE, far);
  const to = { x: at.x + (dx / far) * before, z: at.z + (dz / far) * before };
  probe.position.set(to.x, groundYIn(world, to.x, to.z) + EYE_HEIGHT, to.z);
  probe.lookAt(at.x, at.y, at.z);
  probe.updateMatrixWorld();
  const offered = findTarget({ camera: probe, pos: { current: probe.position } }, st);
  if (isMeant(offered, at, wall < ground ? MEANT_OF_A_WALL : MEANT)) return { at, to, what: { id: offered.id, kind: offered.kind } };
  return { at, to: wall < ground ? to : at };
}
