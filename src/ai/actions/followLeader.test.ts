// Tam and where the player goes.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { CASTLE_AT } from '@/game/data/castles';
import { playerState, resetPlayerState } from '@/game/playerState';
import { ownToWorld } from '@/lib/math';
import type { Activity } from '../core/Reasoner';
import type { Agent, Intent } from '../core/Agent';
import { createBlackboard } from '../core/Blackboard';
import { FOLLOW_LEADER } from './followLeader';

const WORLD = 'template-01', GROUND = 15;
let tam: Agent, follows: Activity;
/** a spot so many metres in from the foot of the castle's bridge */
const inward = (far: number) => ownToWorld(CASTLE_AT[WORLD], 0, -far);
/** the player so far in, and `up` metres over the ground there; what Tam does then */
const wants = (far: number, up = 0): Intent | null => {
  Object.assign(playerState, inward(far), { y: GROUND + up, groundY: GROUND });
  follows.update(tam, 0.1, 0);
  return tam.intent;
};
const walksTo = (far: number) => ({ type: 'MOVE_TO', position: { x: expect.closeTo(inward(far).x), z: expect.closeTo(inward(far).z) } });

beforeEach(() => {
  tam = { id: 'tam', archetype: 'companion', position: { y: 0, ...inward(-12) }, yaw: 0, region: WORLD, intent: null, bb: createBlackboard('tam', 'companion', WORLD) } as unknown as Agent;
  follows = FOLLOW_LEADER.createActivity!();
  follows.start(tam, { target: null, now: 0 });
});
afterEach(resetPlayerState);

it('he comes after them, anew when they have gone some way on, and stands before them once he is there', () => {
  expect(wants(-6)).toMatchObject(walksTo(-6));
  expect(wants(-5)).toMatchObject(walksTo(-6));
  expect(wants(-2)).toMatchObject(walksTo(-2));
  Object.assign(tam.position, inward(-3));
  expect(wants(-2)?.type).toBe('FACE');
});

it('he goes no farther than the bridge when they go up into a castle, and comes on when they are down again', () => {
  wants(-1);
  for (const [far, up] of [[2, 0.8], [5, 2.5], [9, 2.7]]) expect(wants(far, up)).toMatchObject(walksTo(-1));
  Object.assign(tam.position, inward(-2)); // (he is there)
  expect(wants(9, 2.7)).toMatchObject({ type: 'FACE', target: inward(9) });
  expect(wants(-6)).toMatchObject(walksTo(-6));
});

it('he does go in under it with one who does', () => {
  expect(wants(9)).toMatchObject(walksTo(9));
});
