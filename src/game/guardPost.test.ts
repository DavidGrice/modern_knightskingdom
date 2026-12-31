// A guard's way up to a post on a tower or a castle's wall and down again: through no stone, never on the side of the foe,
// and at no point through the air.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mulberry32 } from '@/lib/rng';
import * as THREE from 'three';
import { EYE_HEIGHT } from './data/world';
import { BUILDABLE_BY_ID } from './data/buildables';
import { GUARD, type Posted } from './data/posts';
import { registerDefender, resetDefenders, type DefenderState } from './defenders';
import { findHisFeet, guardsPost, isBetween, isUpThere, pass, postLadders, wayTo, wayToRaider } from './guardPost';
import { layHomeGround } from './ground';
import { rebuildNav } from './navgrid';
import { KEEP_SITE_ID, siteById, siteCovers } from './sites/sites';
import { findTarget } from './interaction/findTarget';
import { performAction } from './interaction/performAction';
import { roomFor, topUnder } from './solidGeometry';
import { solidsIn } from './solids';
import { useGameStore } from './store/gameStore';
import type { CharacterConfig, PlacedBuilding, Villager } from './types';
import { ladderOf, onTheWay, stillStands, type WayUp } from './wayUp';
import { footing, notHeld, stopAtSolids, tellHeld } from './walking';
import { onTheBank, setWaterworks } from './waterworks';
import { plate } from '@/testing/ground';

const HERO: CharacterConfig = { name: 'Posts', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const piece = (id: string, type: string, x: number, z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type, x, z, rot: 0, built: 1, ...over });
const DT = 1 / 30;
/** how much closer to the stone a crossbowman stands who leans out over the parapet, and a hair (metres) */
const TO_IT = 0.11;

beforeEach(() => {
  game().newGame(HERO);
  useGameStore.setState({ nodes: [], buildings: [] });
});
afterEach(() => {
  vi.restoreAllMocks();
  layHomeGround(null);
  resetDefenders(new Set());
});

const SIDES = ['n', 'e', 's', 'w'], CORNERS = ['nw', 'ne', 'se', 'sw'];
/** a castle at (0, 0) with a wall-walk on every side, but for its gatehouse to the north */
function castle() {
  game().foundKeep(0, 0, 0);
  const parts = Object.fromEntries([...SIDES.map((s) => [s, s === 'n' ? 'gatehouse' : 'wall_crenel']), ...CORNERS.map((s) => [s, 'corner_block'])]);
  useGameStore.setState({ keep: { ...game().keep!, parts, built: Object.fromEntries(Object.keys(parts).map((s) => [s, 1])) } });
  return siteById(game(), KEEP_SITE_ID)!;
}
/** a guard's post on something, and his way up there */
const manned = (stationId: string, loadout: Villager['loadout'] = 'halberd') => {
  const up = guardsPost(game(), { stationId, loadout })!;
  return { post: up.at, way: wayTo(game(), up) };
};
/** every spot of a way, a hand apart, and whether there is room for him in each */
const spots = (way: WayUp) => Array.from({ length: Math.ceil(way.long / 0.1) + 1 }, (_, i) => onTheWay(way, Math.min(way.long, i * 0.1), true));
const hasRoom = ({ x, y, z }: { x: number; y: number; z: number }) => (
  roomFor(solidsIn(null), [], x, z, { r: GUARD.r - TO_IT, low: y + GUARD.step, high: y + GUARD.tall })
);
/** how far before the post, as he looks out there, a spot is */
const before = (post: Posted, { x, z }: { x: number; z: number }) => -(x - post.x) * Math.sin(post.yaw) - (z - post.z) * Math.cos(post.yaw);

describe('the way to its foot', () => {
  it('leads through the narrow yard round a Great Hall, to every wall and corner of the castle, and nothing stops him on it', () => {
    for (const [x, z] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) {
      useGameStore.setState({ keep: null, buildings: [] });
      game().foundKeep(x, z, 0);
      const parts = { ...Object.fromEntries(SIDES.map((s) => [s, s === 'n' ? 'gatehouse' : 'wall_crenel'])), ...Object.fromEntries(CORNERS.map((s) => [s, 'corner_turret'])), hall: 'great_hall' };
      useGameStore.setState({ keep: { ...game().keep!, parts, built: Object.fromEntries(Object.keys(parts).map((s) => [s, 1])) } });
      rebuildNav();
      for (const socket of ['e', 's', 'w', ...CORNERS]) {
        vi.spyOn(Math, 'random').mockImplementation(mulberry32(socket.length * 100 + x * 10 + z));
        resetDefenders(new Set());
        const { way } = manned(`keep:${socket}`), ds = registerDefender('g', x, 0, z - 20), held = notHeld();
        ds.climb = null;
        let seconds = 0;
        for (; seconds < 40 && !ds.climb; seconds += DT) {
          const from = { x: ds.x, z: ds.z };
          pass(ds, way, 2, DT);
          if (!ds.climb) tellHeld(held, ds, stopAtSolids(null, ds, from, GUARD.r), true, DT);
        }
        expect([x, z, socket, seconds < 40, held.met < 0.5]).toEqual([x, z, socket, true, true]);
      }
    }
  });
});

describe('the way up', () => {
  it('to a tower goes from the ground to the post, through no stone, by its back or its side, whichever way it is turned', () => {
    for (const rot of [0, 1, 2, 3] as const) {
      for (const kind of ['bow', 'halberd'] as const) {
        useGameStore.setState({ buildings: [piece('t', 'tower', 20, 20, { rot })] });
        const { post, way } = manned('t', kind), all = spots(way);
        expect(all[0].y).toBe(0);
        expect(all.at(-1)).toMatchObject({ x: post.x, y: post.y, z: post.z });
        expect(all.filter((at) => !hasRoom(at))).toEqual([]);
        for (const at of all.filter(({ y }) => y < post.y)) expect(before(post, at)).toBeLessThan(0.5);
        // he climbs with his face to the tower
        const [foot] = way.corners, { yaw } = all[1];
        expect(Math.cos(yaw! - Math.atan2(foot.x - 20, foot.z - 20))).toBeGreaterThan(0.6);
      }
    }
  });

  it('to a tower in a line of walls goes up on their inner side; and beside it, if there is no room behind', () => {
    const walls = (type: string, rot: PlacedBuilding['rot'], half: number) => [-1, 1].map((side) => (
      piece(`${side}`, type, 20 + (rot % 2 ? 0 : side * half), 20 + (rot % 2 ? side * half : 0), { rot })
    ));
    for (const rot of [0, 1, 2, 3] as const) {
      for (const [type, half] of [['palisade', 4], ['mc005', 6], ['gate', 4]] as const) {
        useGameStore.setState({ buildings: [piece('t', 'tower', 20, 20, { rot }), ...walls(type, rot, half)] });
        const { post, way } = manned('t'), middle = before(post, { x: 20, z: 20 });
        expect([rot, type, middle - before(post, way.corners[0]) > 1.2]).toEqual([rot, type, true]);
        expect([rot, type, spots(way).filter((at) => !hasRoom(at))]).toEqual([rot, type, []]);
      }
    }
    // (looking north, with a tower right behind it)
    useGameStore.setState({ buildings: [piece('t', 'tower', 20, 20), piece('other', 'tower', 20, 24)] });
    const { way } = manned('t');
    expect([Math.abs(way.corners[0].x - 20) > 2, spots(way).filter((at) => !hasRoom(at))]).toEqual([true, []]);
  });

  it("to a castle's wall goes up from its bailey, through no stone, to a wall on any side and to a corner", () => {
    const site = castle();
    for (const socket of [...SIDES, ...CORNERS]) {
      if (!guardsPost(game(), { stationId: `keep:${socket}` })) continue;
      const { way } = manned(`keep:${socket}`);
      expect([socket, siteCovers(site, way.corners[0].x, way.corners[0].z)]).toEqual([socket, true]);
      expect([socket, spots(way).filter((at) => !hasRoom(at))]).toEqual([socket, []]);
    }
  });

  it('goes round what the player builds against it, and stays the very same as long as nothing near it is different', () => {
    const tower = piece('t', 'tower', 20, 20);
    useGameStore.setState({ buildings: [tower] });
    const { way } = manned('t', 'bow'), [foot] = way.corners;
    useGameStore.setState({ buildings: [tower, piece('far', 'palisade', 45, 20)] });
    expect(manned('t', 'bow').way).toBe(way);
    useGameStore.setState({ buildings: [tower, piece('shed', 'tower', foot.x + Math.sign(foot.x - 20) * 1, foot.z + Math.sign(foot.z - 20) * 1)] });
    const other = manned('t', 'bow').way;
    expect(other).not.toBe(way);
    expect(spots(other).filter((at) => !hasRoom(at))).toEqual([]);
  });

  it('does not start in a tree, nor go over what is too high to climb', () => {
    const footOf = (x: number, ...more: PlacedBuilding[]) => {
      useGameStore.setState({ buildings: [piece(`t${x}`, 'tower', x, 20), ...more] });
      const { post, way } = manned(`t${x}`);
      return { x: way.corners[0].x - x, z: way.corners[0].z - 20, over: Math.max(...way.corners.map((c) => c.y)) - post.y };
    };
    const { over, ...foot } = footOf(20);
    expect(over).toBeLessThan(1.3);
    useGameStore.setState({ nodes: [{ id: 'tree', kind: 'tree', x: 60 + foot.x, z: 20 + foot.z, scale: 1, respawnAt: null }] as never });
    const other = footOf(60);
    expect(Math.hypot(other.x - foot.x, other.z - foot.z)).toBeGreaterThan(0.55 + GUARD.r);
    // something high all along the side that he went up by
    const [sx, sz] = [Math.abs(foot.x) > 2 ? Math.sign(foot.x) : 0, Math.abs(foot.z) > 2 ? Math.sign(foot.z) : 0];
    const next = footOf(100, piece('high', 'tower', 100 + sx * 4, 20 + sz * 4));
    expect(next.over).toBeLessThan(1.3);
    expect(Math.hypot(next.x - foot.x, next.z - foot.z)).toBeGreaterThan(1);
  });

  it('starts on dry land, also once a moat has been dug where it did', () => {
    useGameStore.setState({ buildings: [piece('t', 'tower', 0, 4, { rot: 3 })] });
    const [foot] = manned('t').way.corners;
    setWaterworks([{ id: 'w', x: foot.x, z: foot.z, halfX: 1, halfZ: 1 } as never]);
    const [other] = manned('t').way.corners;
    setWaterworks([]);
    expect([onTheBank(other.x, other.z).moved, Math.hypot(other.x - foot.x, other.z - foot.z) > 1.6]).toEqual([false, true]);
    expect(manned('t').way.corners[0]).toEqual(foot);
  });

  it('starts from the ground as it lies there', () => {
    useGameStore.setState({ buildings: [piece('t', 'tower', 20, 20, { y: 1.5 })] });
    layHomeGround(plate(20, 1.5, 20, 30));
    expect(manned('t').way.corners[0].y).toBeCloseTo(1.5, 6);
    // (and as it lies there once it has loaded, not as it was before)
    layHomeGround(plate(20, 1, 20, 30));
    expect(manned('t').way.corners[0].y).toBeCloseTo(1, 6);
  });

  it('to a raider is there only for one who has climbed the wall', () => {
    castle();
    expect(wayToRaider(game(), { elevated: true, ladderSocketId: 'e' })?.corners.at(-1)!.y).toBeGreaterThan(3);
    expect([wayToRaider(game(), { ladderSocketId: 'e' }), wayToRaider(game(), {})]).toEqual([null, null]);
  });
});

describe("the ladder at a guard's post", () => {
  const sworn = (id: string, stationId?: string, loadout: Villager['loadout'] = 'halberd', job: Villager['job'] = 'defender') => (
    { id, name: id, job, level: 1, world: null, stationId, loadout } as Villager
  );

  it('stands before whoever climbs the way there, and out over what he climbs over; one for each post, whoever has it', () => {
    castle();
    useGameStore.setState({
      buildings: [piece('t', 'tower', 40, 20), piece('u', 'tower', 40, 40, { built: 0.5 }), piece('s', 'stockpile', 60, 20)],
      villagers: [
        sworn('a', 't'), sworn('b', 't', 'bow'), sworn('c', 'keep:e', 'bow'), sworn('d', 'u'), sworn('e', 's'), sworn('f'),
        sworn('g', 'keep:s', 'bow', 'farmer'),
      ],
    });
    const all = postLadders(game());
    expect(all.map(({ id, what }) => [id, what])).toEqual([['t', BUILDABLE_BY_ID.tower.name], ['keep:e', 'wall walk']]);
    for (const { id, foot, top, height, y, x, z } of all) {
      const { way } = manned(id);
      expect(manned(id, 'bow').way.corners.slice(0, way.corners.length)).toEqual(way.corners);
      expect([foot, y]).toEqual([way.corners[0], foot.y]);
      expect(height).toBeGreaterThan(Math.max(...way.corners.map((c) => c.y)) - foot.y);
      // between him and the wall, and in none of its stone
      const far = Math.hypot(top.x - foot.x, top.z - foot.z), before = Math.hypot(x - foot.x, z - foot.z);
      expect([before > 0.2, before < 0.3, before < far]).toEqual([true, true, true]);
      expect(roomFor(solidsIn(null), [], x, z, { r: 0.04, low: 0.1, high: top.y - 0.1 })).toBe(true);
    }
  });

  it('is none where a way goes straight up under the post', () => {
    expect(ladderOf({ corners: [{ x: 1, y: 0, z: 1 }, { x: 1, y: 3, z: 1 }], walk: 1, at: [0, 3], long: 3 })).toBeNull();
  });

  it('takes the player up to the guard, and down again', () => {
    useGameStore.setState({ buildings: [piece('t', 'tower', 20, 20)], villagers: [sworn('a', 't')] });
    const [{ foot, top, yaw, x, z }] = postLadders(game()), notes: string[] = [];
    useGameStore.setState({ notify: (text: string) => { notes.push(text); } });
    // the player at its foot, looking at it
    const camera = new THREE.PerspectiveCamera(), current = () => new THREE.Vector3();
    const ctx = { camera, pos: { current: current() }, vel: { current: current() }, grounded: { current: true }, talkCooldown: { current: 0 }, yaw: { current: yaw } };
    const looks = (y: number) => {
      camera.position.copy(ctx.pos.current);
      camera.lookAt(x, y, z);
      camera.updateMatrixWorld(true);
      return findTarget(ctx, game());
    };
    ctx.pos.current.set(foot.x, foot.y + EYE_HEIGHT, foot.z);
    const up = looks(1.2);
    expect(up).toMatchObject({ kind: 'climb', actionable: true, label: `Climb to the ${BUILDABLE_BY_ID.tower.name}` });
    performAction(ctx, up!, game());
    const { x: px, y: py, z: pz } = ctx.pos.current;
    expect([px, py - EYE_HEIGHT, pz]).toEqual([top.x, top.y, top.z]);
    expect(notes).toEqual([`You climb onto the ${BUILDABLE_BY_ID.tower.name}.`]);
    const down = looks(top.y);
    expect(down).toMatchObject({ kind: 'climb_down' });
    performAction(ctx, down!, game());
    expect(ctx.pos.current.toArray()).toEqual([foot.x, foot.y + EYE_HEIGHT, foot.z]);
  });
});

describe('a guard on his way', () => {
  const TOWER = piece('t', 'tower', 20, 20);
  const post = () => manned('t').post;
  const guard = (x: number, z: number): DefenderState => registerDefender('g1', x, 0, z);
  /** frames until he is there, and every place he was at */
  function goes(ds: DefenderState, way: WayUp | null) {
    const at = [{ x: ds.x, y: ds.y, z: ds.z }];
    for (let f = 0; f < 900; f++) {
      findHisFeet(ds, way);
      if (!pass(ds, way, 1.5, DT)) return at;
      at.push({ x: ds.x, y: ds.y, z: ds.z });
    }
    throw new Error('he never got there');
  }
  const longest = (at: { x: number; y: number; z: number }[]) => (
    Math.max(...at.slice(1).map((p, i) => Math.hypot(p.x - at[i].x, p.y - at[i].y, p.z - at[i].z)))
  );

  beforeEach(() => {
    useGameStore.setState({ buildings: [TOWER] });
    rebuildNav();
  });

  it('starts out on his post, or on the ground if that is where it is', () => {
    const up = manned('t').way, ds = guard(post().x, post().z);
    findHisFeet(ds, up);
    expect([isUpThere(ds), ds.elevated, ds.y]).toEqual([true, true, post().y]);
    resetDefenders(new Set());
    const other = guard(5, 5);
    findHisFeet(other, null);
    expect([isUpThere(other), isBetween(other), other.elevated, other.y]).toEqual([false, false, false, 0]);
  });

  it('starts anew in the next session, wherever he was in the last one', () => {
    const up = manned('t').way, ds = guard(20, 28);
    findHisFeet(ds, null);
    goes(ds, up);
    resetDefenders(new Set(['g1']));
    expect([ds.climb, ds.elevated, ds.lift]).toEqual([undefined, false, 0]);
    // (with no tower in that one)
    findHisFeet(ds, null);
    expect([isUpThere(ds), ds.x, ds.y, ds.z]).toEqual([false, 20, 0, 28]);
  });

  it('walks to the foot of it, climbs up and climbs down again, a bit at a time', () => {
    const up = manned('t').way, ds = guard(20, 28);
    findHisFeet(ds, null);
    const ascent = goes(ds, up);
    expect([isUpThere(ds), ds.x, ds.y, ds.z]).toEqual([true, expect.closeTo(post().x, 6), expect.closeTo(post().y, 6), expect.closeTo(post().z, 6)]);
    const descent = goes(ds, null);
    expect([ds.climb, ds.y]).toEqual([null, 0]);
    // (he climbs 2 m a second)
    expect(longest(ascent)).toBeLessThan(2.1 * DT);
    expect(longest(descent)).toBeLessThan(2.1 * DT);
    for (const at of [...ascent, ...descent]) if (at.y > 0.01) expect(hasRoom(at)).toBe(true);
  });

  it('turns back halfway when he is wanted on the ground after all, and up again', () => {
    const up = manned('t').way, ds = guard(post().x, post().z);
    findHisFeet(ds, up);
    for (let f = 0; f < 400 && !(isBetween(ds) && ds.y < 1.5); f++) pass(ds, null, 1.5, DT);
    const { y } = ds;
    pass(ds, up, 1.5, DT);
    expect(ds.y).toBeGreaterThan(y);
    goes(ds, up);
    expect(isUpThere(ds)).toBe(true);
  });

  it('is out of the reach of raiders only once he is a man\'s height up', () => {
    const up = manned('t').way, ds = guard(post().x, post().z);
    findHisFeet(ds, up);
    const seen = new Set<string>();
    for (let f = 0; f < 400 && pass(ds, null, 1.5, DT); f++) {
      findHisFeet(ds, null);
      seen.add(`${ds.elevated} ${ds.y > 1}`);
    }
    expect([...seen].sort()).toEqual(['false false', 'true true']);
  });

  it('comes down to the ground when what he stood on is gone', () => {
    const up = manned('t').way, { y: top } = post(), ds = guard(post().x, post().z);
    findHisFeet(ds, up);
    useGameStore.setState({ buildings: [] });
    expect(stillStands(up)).toBe(false);
    findHisFeet(ds, null);
    expect([ds.climb, ds.elevated]).toEqual([null, false]);
    const heights = Array.from({ length: 60 }, () => footing(null, ds, DT));
    expect([heights[0] < top, heights[0] > top - 0.5, heights.at(-1)]).toEqual([true, true, 0]);
    expect(topUnder(solidsIn(null), ds.x, ds.z, 0, 99)).toBe(-Infinity);
  });
});
