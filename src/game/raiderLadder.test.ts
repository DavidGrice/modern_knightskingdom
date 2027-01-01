import { beforeEach, describe, expect, it } from 'vitest';
import {
  climbPose, CLIMBER_STAGGER, ladderFoot, raiderLadderState, resetRaiderLadder, LADDER_RUNG_REACH, STAIR,
} from './raiderLadder';
import { shapeOf } from './data/shapes';
import { homeGroundY } from './ground';
import { KEEP_SITE_ID, siteById, sitePost, siteSocketWorld } from './sites/sites';
import { roomFor, topUnder } from './solidGeometry';
import { siteSolids } from './solids';
import { useGameStore } from './store/gameStore';
import { ownToWorld } from '@/lib/math';

const near = ({ x, z }: { x: number; z: number }) => ({ x: expect.closeTo(x, 9), z: expect.closeTo(z, 9) });
const HERO = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
/** the game's own ladder at one piece of wall of a castle that has no other, at (40, -20) and turned a little: a run with
 *  battlements, or at a corner a turret */
function plant(socket: string, turn = 0) {
  const st = useGameStore.getState();
  st.newGame(HERO as never);
  st.foundKeep(40, -20, turn);
  const keep = useGameStore.getState().keep!;
  useGameStore.setState({ keep: { ...keep, parts: { [socket]: socket.length === 1 ? 'wall_crenel' : 'corner_turret' }, built: { [socket]: 1 } } });
  raiderLadderState.active = false;
  resetRaiderLadder(socket);
  expect(raiderLadderState.active).toBe(true);
}
const SOCKETS = ['n', 'e', 's', 'w', 'nw', 'ne', 'se', 'sw'];

beforeEach(() => { plant('n'); });

describe('the foot of the rungs', () => {
  it('is a pace and a quarter out from the middle of the ladder, on the side away from the wall', () => {
    expect(LADDER_RUNG_REACH).toBe(1.25);
    // against the north wall: the wall is to the south (+z) of the ladder, so the rungs are to its north
    Object.assign(raiderLadderState, { baseX: 0, baseZ: -9.3, baseYaw: Math.PI });
    const north = ladderFoot({ x: NaN, z: NaN });
    expect(north.x).toBeCloseTo(0, 12);
    expect(north.z).toBeCloseTo(-9.3 - 1.25, 12);
    // against the east wall (the ladder faces west, towards -x): the rungs are to its east
    Object.assign(raiderLadderState, { baseX: 10.5, baseZ: 0, baseYaw: Math.PI / 2 });
    const east = ladderFoot({ x: NaN, z: NaN });
    expect(east.x).toBeCloseTo(10.5 + 1.25, 12);
    expect(east.z).toBeCloseTo(0, 12);
  });

  it('lies straight out from the gap in the battlements, that much further than the ladder on the wall — wherever the game plants one', () => {
    for (const socket of SOCKETS) {
      plant(socket, 0.5);
      const site = siteById(useGameStore.getState(), KEEP_SITE_ID)!, { x, z, yaw, across } = siteSocketWorld(site, socket)!;
      const { baseX, baseZ, way } = raiderLadderState, gap = sitePost(site, socket)!;
      // up it one gets in where the battlements have a gap
      expect(way.corners.at(-1)).toEqual({ x: gap.x, y: gap.y, z: gap.z });
      // which the ladder stands before, as far out as the piece of wall and it itself are deep
      const beside = (gap.x - x) * Math.cos(yaw) - (gap.z - z) * Math.sin(yaw);
      const out = (far: number) => near(ownToWorld({ x, z, turn: yaw }, beside, -far));
      expect({ x: baseX, z: baseZ }).toEqual(out(across + 1.3));
      expect(ladderFoot({ x: NaN, z: NaN })).toEqual(out(across + 1.3 + 1.25));
      // and it comes straight in from farther out
      expect({ x: raiderLadderState.x, z: raiderLadderState.z }).toEqual(out(across + 1.3 + 13));
      // (a corner's gap is not in its middle)
      expect(Math.abs(beside) > 0.5).toBe(socket.length === 2);
    }
  });
});

describe('the climb', () => {
  const FRAME = 1 / 60;
  /** every moment of it, and the one it is done in */
  function climb() {
    const all = [];
    for (let t = 0; all.length < 600; t += FRAME) {
      all.push(climbPose(t));
      if (all.at(-1)!.over) break;
    }
    return all;
  }

  it('begins at the foot of the rungs, where he waits his turn, and ends on the walk', () => {
    const foot = ladderFoot({ x: NaN, z: NaN }), at = { ...near(foot), y: homeGroundY(foot.x, foot.z), over: false };
    expect([climbPose(-0.6), climbPose(0)]).toEqual([at, at]);
    const { x, y, z } = raiderLadderState.way.corners.at(-1)!, done = { ...near({ x, z }), y: expect.closeTo(y, 9), over: true };
    expect([climb().at(-1), climbPose(60)]).toEqual([done, done]);
  });

  it('goes up the rungs, over the ladder, up the wall and over its battlements: through no stone, at every wall of a castle', () => {
    for (const socket of SOCKETS) {
      plant(socket, 0.5);
      const all = climb(), stones = siteSolids(null), { y: walk } = all.at(-1)!;
      for (const { x, y, z } of all) expect(roomFor(stones, [], x, z, { r: 0.25, low: y + 0.05, high: y + 1.8 }), `${socket}: ${x} ${y} ${z}`).toBe(true);
      // over the top of what the walk has before it there
      expect(Math.max(...all.map(({ y }) => y)) - walk, socket).toBeCloseTo(0.96, 1);
      expect(stones.length).toBe(1);
    }
  });

  it('has something under him wherever he goes to the side, and not the air', () => {
    const { baseX, baseZ } = raiderLadderState, stair = shapeOf(STAIR).top, all = climb(), stones = siteSolids(null);
    const aside = all.filter(({ x, z }, i) => i && Math.hypot(x - all[i - 1].x, z - all[i - 1].z) > 0.01);
    expect(aside.length).toBeGreaterThan(30);
    for (const { x, y, z } of aside) {
      const onTheLadder = Math.hypot(x - baseX, z - baseZ) < 1.6 && Math.abs(y - homeGroundY(x, z) - stair) < 0.1;
      expect(onTheLadder || y - topUnder(stones, x, z, 0.35, Infinity) < 0.1, `${x} ${y} ${z}`).toBe(true);
    }
  });

  it('takes some three seconds, and who comes after him has his feet over his head', () => {
    const all = climb();
    expect([all.length * FRAME > 2.5, all.length * FRAME < 3.5]).toEqual([true, true]);
    expect(climbPose(CLIMBER_STAGGER).y - climbPose(0).y).toBeGreaterThan(1.7);
  });
});
