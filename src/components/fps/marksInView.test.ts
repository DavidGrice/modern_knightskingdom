// Whom the player can see, for them to mark.
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { useEnemyStore } from '@/game/combat';
import { layHomeGround } from '@/game/ground';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import { aimState } from '@/game/targeting';
import { foe } from '@/testing/foes';
import { block } from '@/testing/ground';
import { begin } from '@/testing/session';
import { foesInView } from './marksInView';

const camera = new THREE.PerspectiveCamera(60, 16 / 9);
/** a look to the north from (0, 0), or to where it is told */
const look = (x = 0, y = 1.6, z = -10, from = new THREE.Vector3(0, 1.6, 0)) => {
  camera.position.copy(from);
  camera.lookAt(x, y, z);
  return foesInView(camera, useGameStore.getState().destination);
};
const seen = (...a: Parameters<typeof look>) => look(...a).seen.map((one) => one.foe);

beforeEach(() => {
  begin();
  useEnemyStore.getState().clear();
  Object.assign(playerState, { x: 0, y: 0, z: 0 });
  aimState.target = null;
});
afterEach(() => {
  layHomeGround(null);
  aimState.target = null;
});

it('is who is on the screen, within 70 m, on their feet and in this world; the nearest first', () => {
  const far = foe(9, -60), near = foe(-3, -8);
  foe(0, 8); // behind them
  foe(30, -10); // out at the side
  foe(0, -75);
  foe(0, -20, 'bandit', 'template-01');
  foe(0, -5, 'storm'); // (a duel is between two)
  foe(1, -9).mob.state = 'dying';
  expect(look().seen).toEqual([{ foe: near, far: expect.closeTo(8.57, 1) }, { foe: far, far: expect.closeTo(60.68, 1) }]);
});

it('is also whoever is half off the edge of it, or up on a wall', () => {
  const half = 10 * Math.tan(THREE.MathUtils.degToRad(30)) * (16 / 9), edge = foe(half + 0.4, -10), up = foe(0, -20);
  Object.assign(up.mob, { elevated: true, postY: 6 });
  expect(seen()).toEqual([edge, up]);
  up.mob.postY = 40;
  expect(seen()).toEqual([edge]);
});

it('is nobody behind a hill or a wall, but whoever looks over it is', () => {
  const hides = foe(0, -20);
  layHomeGround(new THREE.Group().add(block(0, -18.5, 3, 0.5, 3)));
  expect(seen()).toEqual([]);
  layHomeGround(new THREE.Group().add(block(0, -18.5, 3, 0.5, 1.45)));
  expect(seen()).toEqual([hides]);
});

it('goes by what the player sees and not the camera behind them', () => {
  const him = foe(0, -10);
  layHomeGround(new THREE.Group().add(block(0, 2.5, 3, 0.5, 6))); // a wall between the two
  expect(seen(0, 1.6, -10, new THREE.Vector3(0, 2.4, 4.6))).toEqual([him]);
});

it('has the one under the crosshair as the focus, or the nearest to it, but nobody far from it', () => {
  const left = foe(-1, -20), right = foe(1.6, -20);
  expect(look().focus).toBe(left);
  expect(look(0.5).focus).toBe(right);
  expect(look(10, 1.6, -20).focus).toBeNull();
  // (who the crosshair is on has been worked out by the parts of their body)
  aimState.target = { key: `enemy:${right.id}` } as typeof aimState.target;
  expect(look().focus).toBe(right);
});

it('is twelve at the most, the nearest, and the focus among them', () => {
  const row = Array.from({ length: 14 }, (_, i) => foe(-8, -14 - i)), focus = foe(0, -60);
  const { seen: all, focus: one } = look();
  expect([one, all[0].foe, all.length]).toEqual([focus, focus, 12]);
  expect(all.slice(1).map(({ foe: each }) => each)).toEqual(row.slice(0, 11));
});
