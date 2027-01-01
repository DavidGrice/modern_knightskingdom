// The places the game has laid itself, as the player finds them who travels there: where they come in, what they can walk on
// and what stops them, down in the mine and up on the hill over it. All with the real walk (playerPhysics/locomotion.ts) on
// the ground that the places lay.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOLLOW_LEADER } from '@/ai/actions/followLeader';
import { Agent } from '@/ai/core/Agent';
import { stepLocomotion } from '@/ai/core/Locomotion';
import { placeCamera } from '@/components/fps/cameraRig';
import { BRICK } from '@/game/brickwork/lay';
import { hollowAt } from '@/game/brickwork/rock';
import { gameClock } from '@/game/clock';
import { stepBolt, type Bolt } from '@/game/combat/projectiles';
import { STONES, type Stone } from '@/game/crafting/jewels';
import { DEFAULT_KEYBINDS } from '@/game/data/keybinds';
import { EYE_HEIGHT, PLAYER_RADIUS } from '@/game/data/world';
import { OWN_DESTINATIONS, TEMPLATE_ARRIVAL_SPAWN } from '@/game/data/worlds';
import { LAND, landAt, WOODS as HILL_WOODS } from '@/game/deeps/land';
import { looseIn, spotBy } from '@/game/deeps/loose';
import { CHAMBERS, CRYSTALS, heightOf, LAKE, STUD, TOWER } from '@/game/deeps/plan';
import { EAST, NORTH, SOUTH, WEST } from '@/game/facing';
import { LAND_HALF, WOODS as GARDEN_WOODS } from '@/game/gardens/land';
import { CELLS, ENTRANCE, mazeOf, MIDDLE, middleOf } from '@/game/gardens/maze';
import { DRESSING, FOUNTAIN, GROUNDS, HEDGE, MAZE, METRES, TERRACE } from '@/game/gardens/plan';
import { SINKING, tendMaze } from '@/game/gardens/today';
import { getMountedRegion, goByFloorOf, groundOnTheWay, groundYIn, isBeneath, visitedGroundAt } from '@/game/ground';
import { findTarget } from '@/game/interaction/findTarget';
import { looseJewels } from '@/game/interaction/jewels';
import { getNavGrid } from '@/game/nav/registry';
import { theDeeps } from '@/game/ownPlaces';
import { walk } from '@/game/playerPhysics/locomotion';
import { newFloorTrack } from '@/game/playerPhysics/vertical';
import { playerState } from '@/game/playerState';
import { countryY } from '@/game/realm/country';
import { LOTS } from '@/game/realm/plan';
import { sceneryIn } from '@/game/scenery';
import { roomFor, within } from '@/game/solidGeometry';
import { solidsIn, standingSolids } from '@/game/solids';
import { useGameStore } from '@/game/store/gameStore';
import { audio } from '@/lib/audio';
import { mulberry32 } from '@/lib/rng';
import { mountScene, type Mounted } from '@/testing/scene';
import { begin, game } from '@/testing/session';
import { GRASS } from './grass';
import TemplateWorld from './TemplateWorld';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('./useRippleTexture', async () => {
  const { Texture } = await import('three');
  return { useRippleTexture: () => new Texture() };
});
vi.mock('./LabFlame', () => ({ default: () => null }));
vi.mock('@/components/places/IsleDragon', () => ({ default: () => null }));
vi.mock('@/lib/minifigRig', async (original) => ({
  ...(await original<object>()), assembleRiggedMinifig: async () => (await import('@/testing/figure')).bareRig(),
}));

let mounted: Mounted;
let origin = { x: 0, z: 0 };
const feet = new THREE.Vector3();
let grounded = { current: true };

async function come(id: string): Promise<void> {
  begin({ destination: id, notify: () => {} });
  mounted = await mountScene(createElement(TemplateWorld));
  origin = OWN_DESTINATIONS.find((d) => d.id === id)!.origin;
}
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
});
afterEach(async () => {
  await mounted.unmount();
  begin();
  vi.restoreAllMocks();
});

/** the player is at (x, z), metres from the middle of the place, on the floor nearest to `y`; and goes so many seconds ahead */
function stand(x: number, y: number, z: number): void {
  feet.set(x, y, z);
  grounded = { current: true };
}
function go(yaw: number, seconds: number, ...also: ('jump' | 'sprint')[]): THREE.Vector3 {
  const pos = { current: new THREE.Vector3(origin.x + feet.x, feet.y + EYE_HEIGHT, origin.z + feet.z) }, track = { current: newFloorTrack() };
  const [vel, open, burnt, stepped] = [new THREE.Vector3(), true, 1, 0].map((current) => ({ current }));
  for (let i = 0; i < seconds * 60; i++) {
    walk(game(), DEFAULT_KEYBINDS, (code) => ['moveForward' as const, ...also].some((key) => code === DEFAULT_KEYBINDS[key]), pos, { current: yaw }, vel as { current: THREE.Vector3 },
      grounded, open as { current: boolean }, track, burnt as { current: number }, stepped as { current: number }, 1 / 60);
  }
  return feet.set(pos.current.x - origin.x, pos.current.y - EYE_HEIGHT, pos.current.z - origin.z).clone();
}
const groundAt = (x: number, z: number) => visitedGroundAt(origin.x + x, origin.z + z);

describe.each([['queens-gardens', LAND_HALF], ['jewel-deeps', LAND.half * STUD]] as const)('the land of %s', (id, half) => {
  beforeEach(() => come(id));

  it('goes on past its edge as a meadow that lies level with it, as far as its square goes, where the open country begins', () => {
    mounted.scene.updateMatrixWorld(true);
    const grass: THREE.Object3D[] = [];
    mounted.scene.traverse((o) => { if ((o as THREE.Mesh).material === GRASS) grass.push(o); });
    const seen = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(origin.x + x, 90, origin.z + z), new THREE.Vector3(0, -1, 0)).intersectObjects(grass, false).map(({ point }) => point.y);
    const { halfX: end } = LOTS[id];
    for (const along of [-end + 1, -half + 1, 0.3, half - 1, end - 1]) {
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const at = (far: number) => seen(x * far + z * along, z * far + x * along), edge = at(half + 0.5);
        expect(edge).toHaveLength(1); // (once: two of them in the same place would flicker)
        expect(at(end - 0.5)).toEqual(edge);
        expect(at(end + 0.5)).toEqual([]);
        expect(countryY(origin.x + x * end + z * along, origin.z + z * end + x * along)).toBeCloseTo(edge[0], 1);
        if (Math.abs(along) < half) expect(at(half - 0.5)).toEqual([expect.closeTo(edge[0], 1)]);
      }
    }
  });
});

describe.each([['queens-gardens', 1], ['jewel-deeps', 2]] as const)('the ways that lead over the land of %s', (id, many) => {
  beforeEach(() => come(id));

  it('lie on the grass, which nowhere comes through them', () => {
    const ways: THREE.Mesh[] = [], random = mulberry32(9);
    mounted.scene.updateMatrixWorld(true);
    mounted.scene.traverse((o) => { if (o.name === 'a way') ways.push(o as THREE.Mesh); });
    expect(ways).toHaveLength(many);
    goByFloorOf(origin.x, 60, origin.z); // (as one sees them, from above)
    const out: string[] = [];
    for (const { geometry, matrixWorld } of ways) {
      const at = geometry.getAttribute('position'), corner = geometry.getIndex()!, [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
      for (let t = 0; t < corner.count; t += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(at, corner.getX(t + k)).applyMatrix4(matrixWorld));
        for (let n = 0; n < 3; n++) {
          const u = random(), v = random() * (1 - u), p = a.clone().multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v), ground = visitedGroundAt(p.x, p.z), over = p.y - (ground ?? p.y - 0.04);
          if (id === 'jewel-deeps' && Math.abs(ground! - heightOf(0)) < 1e-3) continue; // (it ends under the stones of the quarry)
          if (over < 0.005 || over > 0.2) out.push(`${over.toFixed(3)} at ${(p.x - origin.x).toFixed(1)} ${(p.z - origin.z).toFixed(1)}`);
        }
      }
    }
    expect(out.length, out.sort((p, q) => parseFloat(p) - parseFloat(q)).slice(0, 12).join('; ')).toBe(0);
  });
});

describe("the Queen's Gardens, for whoever comes there", () => {
  beforeEach(() => come('queens-gardens'));

  it('begin on the way in, in the open, and it leads through the gate to the fountain, which stops them', () => {
    expect(getMountedRegion()).toBe('queens-gardens');
    const { x, z, yaw } = TEMPLATE_ARRIVAL_SPAWN['queens-gardens'], y = visitedGroundAt(x, z)!;
    expect(roomFor([...within(solidsIn('queens-gardens'), x, z, 9)], standingSolids('queens-gardens'), x, z, { r: 2, low: y + 0.3, high: y + 2 })).toBe(true);
    stand(x - origin.x, y, z - origin.z);
    const gate = (GROUNDS.z + GROUNDS.d) * METRES.stud, before = go(yaw!, 5);
    expect(before.z).toBeGreaterThan(gate);
    expect(Math.abs(before.x)).toBeLessThan(3);
    const after = go(NORTH, 12);
    expect(after.z).toBeLessThan(gate - 8);
    expect(after.z).toBeGreaterThan(FOUNTAIN.z * METRES.stud);
    expect(go(NORTH, 2).z).toBeCloseTo(after.z, 1);
    expect(after.y).toBeCloseTo(METRES.plate / 2, 2); // on the stones of the walk
  });

  it('go up the stairs of the terrace, one step after the other, to whoever stands up there for the view', () => {
    stand(0, METRES.plate / 2, -8);
    const { y, z } = go(NORTH, 5), top = (TERRACE.high * BRICK + 1) * METRES.plate;
    expect(y).toBeCloseTo(top, 2);
    expect(z).toBeLessThan((TERRACE.z + TERRACE.d) * METRES.stud - 1);
    const { x } = go(WEST, 3);
    expect(x).toBeLessThan((TERRACE.x + 8) * METRES.stud);
  });

  it('have hedges that nobody gets through: of another maze every day', () => {
    const [x, z] = [MAZE.x * METRES.stud, MAZE.z * METRES.stud], y = HEDGE * 3 * METRES.plate / 2, high = { r: 0.05, low: y, high: y + 0.1 };
    const room = (dx: number, dz: number) => roomFor(within(solidsIn('queens-gardens'), origin.x + x + dx, origin.z + z + dz, 1), [], origin.x + x + dx, origin.z + z + dz, high);
    const plan = () => Array.from({ length: 40 }, (_, i) => Array.from({ length: 40 }, (__, k) => (room(i - 20, k - 20) ? ' ' : '#')).join('')).join('\n');
    const today = plan(), others = solidsIn('queens-gardens').length;
    expect(today).toMatch(/ /);
    expect(today).toMatch(/#/);
    expect(plan()).toBe(today);
    begin({ destination: 'queens-gardens', dayCount: 2 });
    expect(plan()).not.toBe(today);
    expect(Math.abs(solidsIn('queens-gardens').length - others)).toBeLessThan(others / 4);
  });
});

describe("what stands in the Queen's Gardens, and who walks in them", () => {
  beforeEach(() => come('queens-gardens'));
  const middle = (cell: number) => ({ x: origin.x + MAZE.x * METRES.stud + middleOf(cell).x, z: origin.z + MAZE.z * METRES.stud + middleOf(cell).z });
  /** the cells one goes through on the shortest way from the entrance of the day's maze to its middle */
  function wayToTheKing(day: number): number[] {
    const { steps, ways } = mazeOf(day), all = [MIDDLE];
    for (let at = MIDDLE; at !== ENTRANCE; all.unshift(at)) at = [-CELLS, 1, CELLS, -1].flatMap((by, way) => (ways[at] & (1 << way) && steps[at + by] === steps[at] - 1 ? [at + by] : []))[0];
    return all;
  }

  it('is their torches and flags where they were set down, on the ground of the place, and every tree of the hills', () => {
    const near = ({ x, z }: { x: number; z: number }) => [x - origin.x, z - origin.z], set = sceneryIn('queens-gardens').flatMap(({ x, z, y = groundYIn('queens-gardens', x, z), of }) => of.map((part) => ({ what: part.what, x: x + part.x, y: y + (part.y ?? 0), z: z + part.z }))).filter(({ what }) => what !== 'signpost');
    expect(set).toHaveLength(DRESSING.length);
    for (const { what, x, z, y = 0 } of DRESSING) expect(set.find((part) => part.what === what && Math.hypot(near(part)[0] - x, near(part)[1] - z) < 1e-6)?.y).toBeCloseTo(y, 6);
    const torches = DRESSING.filter(({ what }) => what === 'torch');
    expect(torches).toHaveLength(6);
    for (const { x, z } of torches) expect(Math.abs(groundAt(x, z)!)).toBeLessThan(METRES.plate); // (on the lawn, or a walk)
    // a tree is as thick as those at home, and they are larger or smaller
    const trees = [...GARDEN_WOODS.tall, ...GARDEN_WOODS.low], rounds = standingSolids('queens-gardens');
    expect(trees.length).toBeGreaterThan(100);
    for (const tree of trees) expect(rounds.filter((round) => Math.hypot(near(round)[0] - tree.x, near(round)[1] - tree.z) < 1e-6)).toEqual([expect.objectContaining({ r: expect.closeTo(0.55, 0) })]);
  });

  it('find the way through the maze by themselves, on any day, after somebody who is a few turns ahead of them', async () => {
    const grid = getNavGrid('queens-gardens'), solids = () => solidsIn('queens-gardens'), mid = { x: origin.x + MAZE.x * METRES.stud, z: origin.z + MAZE.z * METRES.stud };
    for (let day = 0; day < 6; day++) {
      await mounted.change(() => begin({ destination: 'queens-gardens', dayCount: day }));
      const before = middle(ENTRANCE), all = wayToTheKing(day);
      grid.recentre(mid.x, mid.z);
      grid.rebuild();
      expect(grid.reachable(before.x, before.z + 6, mid.x, mid.z + 1.5), `day ${day}`).toBe(true);
      for (let k = 0; k + 7 < all.length; k += 4) {
        const [from, to] = [middle(all[k]), middle(all[k + 6])], way = [from, ...grid.findPath(from.x, from.z, to.x, to.z)!];
        for (const [i, next] of way.entries()) {
          const last = way[Math.max(0, i - 1)], parts = Math.ceil(Math.hypot(next.x - last.x, next.z - last.z) / 0.1) || 1;
          for (let part = 0; part <= parts; part++) {
            const x = last.x + (next.x - last.x) * part / parts, z = last.z + (next.z - last.z) * part / parts;
            if (!roomFor(within(solids(), x, z, 1), [], x, z, { r: 0.2, low: 0.8, high: 1 })) expect.fail(`day ${day}: through a hedge at ${x} ${z}`);
          }
        }
      }
    }
  });

  it('come straight out of the maze once the hedges have sunk for whoever found the King, and so does the player', async () => {
    const grid = getNavGrid('queens-gardens'), hedges = mounted.scene.getObjectByName('the hedges that sink')!, day = game().dayCount;
    const [king, out] = [{ x: middle(MIDDLE).x, z: middle(MIDDLE).z + 3 }, { x: middle(ENTRANCE).x, z: middle(ENTRANCE).z + 6 }], far = Math.hypot(king.x - out.x, king.z - out.z);
    const long = () => { grid.recentre(king.x, king.z); grid.rebuild(); const way = [king, ...grid.findPath(king.x, king.z, out.x, out.z) ?? []]; return way.slice(1).reduce((sum, { x, z }, i) => sum + Math.hypot(x - way[i].x, z - way[i].z), 0); };
    await mounted.frames(2);
    expect([hedges.position.y, hedges.visible]).toEqual([expect.closeTo(0, 6), true]);
    stand(king.x - origin.x, METRES.plate, king.z - origin.z);
    expect(go(SOUTH, 6).z).toBeLessThan(middleOf(ENTRANCE).z + MAZE.z * METRES.stud - 12);
    tendMaze(game(), king.x, king.z);
    expect(game().places.maze).toBe(day);
    gameClock.advance(SINKING / 2000);
    await mounted.frames(2);
    expect(hedges.position.y).toBeLessThan(-1);
    gameClock.advance(SINKING / 1000);
    await mounted.frames(2);
    expect(hedges.visible).toBe(false);
    expect(new THREE.Box3().setFromObject(hedges).max.y).toBeLessThan(METRES.plate);
    expect(long()).toBeLessThan(far * 1.3);
    stand(king.x - origin.x, METRES.plate, king.z - origin.z);
    expect(go(SOUTH, 8).z).toBeGreaterThan(out.z - origin.z);
  });

  it.each(['full', 'simplified'] as const)('keep up with the player who runs through the maze, whether he sees them or not (%s steering)', async (steering) => {
    const far: number[] = [], grid = getNavGrid('queens-gardens');
    let [steps, back, inHedges] = [0, 0, 0];
    vi.spyOn(Math, 'random').mockImplementation(mulberry32(5)); // (when their way is looked for anew)
    for (let day = 0; day < 4; day++) {
      await mounted.change(() => begin({ destination: 'queens-gardens', dayCount: day }));
      const way = [{ x: middle(ENTRANCE).x, z: middle(ENTRANCE).z + 6 }, ...wayToTheKing(day).map(middle)], tam = new Agent(`tam ${day}`, 'companion', way[0].x, way[0].z + 3, 'queens-gardens');
      const following = FOLLOW_LEADER.createActivity!(), last = { x: 0, z: 0 };
      tam.steering = steering;
      Object.assign(playerState, { x: way[0].x, z: way[0].z });
      grid.recentre(way[0].x, way[0].z);
      grid.rebuild();
      following.start(tam, {} as never);
      for (let to = 1, frame = 0; to < way.length; frame++) {
        for (let left = 7 / 60; left > 1e-9 && to < way.length;) {
          const [dx, dz] = [way[to].x - playerState.x, way[to].z - playerState.z], long = Math.hypot(dx, dz), part = Math.min(1, left / long);
          playerState.x += dx * part;
          playerState.z += dz * part;
          left -= long * part;
          if (part === 1) to++;
        }
        if (frame % 60 === 0) grid.recentre(playerState.x, playerState.z);
        if (frame % 20 === 0) following.update(tam, 1 / 3, 0);
        const { x, z } = tam.position;
        stepLocomotion(tam, 1 / 60);
        const [dx, dz] = [tam.position.x - x, tam.position.z - z];
        if (dx || dz) {
          steps++;
          if (!roomFor(within(solidsIn('queens-gardens'), tam.position.x, tam.position.z, 1), [], tam.position.x, tam.position.z, { r: 0.2, low: 0.8, high: 1 })) inHedges++;
          if (dx * last.x + dz * last.z < -0.8 * Math.hypot(dx, dz) * Math.hypot(last.x, last.z)) back++;
          Object.assign(last, { x: dx, z: dz });
        }
        far.push(Math.hypot(tam.position.x - playerState.x, tam.position.z - playerState.z));
      }
    }
    far.sort((a, b) => a - b);
    // (the maze has more ways than one, so now and then he is off on another; but he does not run to and fro on his)
    expect(steps).toBeGreaterThan(1000);
    expect([inHedges, back < steps * 0.02]).toEqual([0, true]);
    expect(far[far.length >> 1]).toBeLessThan(6.5);
    expect(far[Math.floor(far.length * 0.9)]).toBeLessThan(8);
  });
});

describe('the Jewel Deeps, for whoever comes there', () => {
  const { turning, hall, sapphire } = CHAMBERS, north = (z: number) => z * STUD;
  /** the floor of the mine at a stud, and the player is down there */
  function visitedFloor(x: number, z: number): number {
    const floor = heightOf(hollowAt(theDeeps().rock, x, z)![0]);
    goByFloorOf(origin.x + x * STUD, floor, origin.z + z * STUD);
    return floor;
  }
  beforeEach(() => come('jewel-deeps'));

  it('begin on the way in, in sight of the quarry, and it leads into that', () => {
    const { x, z, yaw } = TEMPLATE_ARRIVAL_SPAWN['jewel-deeps'], y = visitedGroundAt(x, z)!;
    expect(roomFor([...within(solidsIn('jewel-deeps'), x, z, 9)], standingSolids('jewel-deeps'), x, z, { r: 2, low: y + 0.3, high: y + 2 })).toBe(true);
    stand(x - origin.x, y, z - origin.z);
    const inside = go(yaw!, 9);
    expect(inside.z).toBeLessThan(20);
    expect(inside.y).toBeCloseTo(heightOf(0), 1);
    expect(isBeneath()).toBe(false);
  });

  it('go down under the hill on the floors of the mine, and never up through its roof', () => {
    stand((turning.x + 2.5) * STUD, heightOf(0), 2);
    const first = go(NORTH, 4);
    expect(first.z).toBeLessThan(north(-24));
    expect(first.y).toBeCloseTo(heightOf(0), 1);
    expect(isBeneath()).toBe(true);
    // the hill is over them, and the ground is what they stand on
    expect(landAt(first.x / STUD, first.z / STUD)).toBeGreaterThan(8);
    expect(groundAt(first.x, first.z)).toBeCloseTo(heightOf(0), 1);
    // from the hall down the stairs to the lake
    stand(12 * STUD, heightOf(0), north(-62));
    const lake = go(NORTH, 5);
    expect(lake.y).toBeCloseTo(heightOf(CHAMBERS.lake.floor), 0);
    expect(isBeneath()).toBe(true);
    // the rock stops them, wherever they go
    stand(sapphire.x * STUD, heightOf(sapphire.floor), north(sapphire.z));
    for (const yaw of [WEST, NORTH, EAST + 0.5]) expect(go(yaw, 6).y).toBeLessThan(heightOf(sapphire.floor) + 2);
  });

  it('hold whoever runs and jumps about in them, wherever they jump, on their floors and beneath the hill', () => {
    const { rock } = theDeeps(), random = mulberry32(71), lost: string[] = [];
    for (const [x, z, floor] of [[-84, -30, CHAMBERS.ruby.floor], [-6.5, -203, CHAMBERS.diamond.floor], [hall.x, hall.z + 8, 0], [CHAMBERS.emerald.x, CHAMBERS.emerald.z + 6, CHAMBERS.emerald.floor]]) {
      stand(x * STUD, heightOf(floor), z * STUD);
      for (let i = 0; i < 24; i++) {
        const at = go(random() * Math.PI * 2, 0.4 + random(), 'jump', 'sprint'), space = hollowAt(rock, at.x / STUD, at.z / STUD);
        if (at.z > -6) break; // (they have found the way out)
        if (!isBeneath() || !space || groundAt(at.x, at.z) === null || at.y > heightOf(space[1])) lost.push(`${at.toArray()}`);
      }
    }
    expect(lost).toEqual([]);
  });

  it('are seen from under their roof by whoever looks over their own shoulder', () => {
    useGameStore.setState({ cameraMode: 'third' });
    const { rock } = theDeeps();
    for (const [x, z] of [[turning.x, -30], [hall.x, -38], [hall.x, hall.z], [CHAMBERS.ruby.x, -43], [12, -170]]) {
      const floor = visitedFloor(x, z);
      for (let turn = 0; turn < 8; turn++) {
        const camera = new THREE.PerspectiveCamera(), eye = { current: new THREE.Vector3(origin.x + x * STUD, floor + EYE_HEIGHT, origin.z + z * STUD) };
        for (let i = 0; i < 60; i++) placeCamera(game(), camera, eye, { current: turn * Math.PI / 4 }, { current: 0 }, 1 / 30);
        const over = hollowAt(rock, (camera.position.x - origin.x) / STUD, (camera.position.z - origin.z) / STUD);
        expect(over && camera.position.y < heightOf(over[1]), `${x} ${z}, ${turn}`).toBe(true);
      }
    }
  });

  it('are seen from over their stairs by whoever looks up on them, with the higher steps behind them', () => {
    useGameStore.setState({ cameraMode: 'third' });
    const under: string[] = [];
    let near = 0;
    for (const [x, z0, z1] of [[12, -98, -66], [LAKE.x, CHAMBERS.diamond.z + 10, LAKE.z - LAKE.rz]]) for (let z = z0; z < z1; z += 1.5) {
      const floor = visitedFloor(x, z);
      for (let turn = 0; turn < 8; turn++) for (const pitch of [0.2, 0.35, 0.5, 0.7]) {
        const camera = new THREE.PerspectiveCamera(), eye = { current: new THREE.Vector3(origin.x + x * STUD, floor + EYE_HEIGHT, origin.z + z * STUD) };
        for (let i = 0; i < 30; i++) placeCamera(game(), camera, eye, { current: turn * Math.PI / 4 }, { current: pitch }, 1 / 30);
        const over = camera.position.y - (groundAt(camera.position.x - origin.x, camera.position.z - origin.z) ?? Infinity);
        if (over < 0.1) under.push(`${over.toFixed(2)} at ${x} ${z.toFixed(1)}, ${turn} ${pitch}`);
        if (camera.position.distanceTo(eye.current) < 2) near++;
      }
    }
    expect(under).toEqual([]);
    expect(near).toBeGreaterThan(0);
  });

  it('let a shot from the quarry fly in at the mouth, as far as the rock behind it', () => {
    const bolt: Bolt = { id: 1, kind: 'bolt', world: 'jewel-deeps', pos: { x: origin.x + turning.x * STUD, y: heightOf(0) + 1.5, z: origin.z + 2.5 }, vel: { x: 0, y: 0, z: -30 }, age: 0, damage: 1 };
    goByFloorOf(bolt.pos.x, heightOf(0), bolt.pos.z);
    expect(isBeneath()).toBe(false);
    for (let i = 0; i < 400 && bolt.stuckAt === undefined; i++) if (stepBolt(bolt, 1 / 60)) break;
    expect(bolt.pos.z - origin.z).toBeLessThan(-10);
    expect(bolt.pos.z - origin.z).toBeGreaterThan(north(hall.z) - 2);
  });

  it('go over the hill as over any other, right over the mine, to the winding tower, whose foot stops them', () => {
    const x = CHAMBERS.ruby.x * STUD, z = TOWER.z * STUD, y = landAt(CHAMBERS.ruby.x, TOWER.z);
    stand(x - 10, y, z);
    const there = go(EAST, 20);
    expect(isBeneath()).toBe(false);
    expect(there.x).toBeLessThan(TOWER.x * STUD - 1);
    expect(there.x).toBeGreaterThan(TOWER.x * STUD - 5);
    expect(there.y).toBeCloseTo(landAt(there.x / STUD, there.z / STUD), 0);
    expect(there.y).toBeGreaterThan(heightOf(LAKE.floor) + 15);
    // and a shot flies against the hill up here, and not down there
    const shot = (height: number) => groundOnTheWay('jewel-deeps', origin.x + x, height, origin.z + z, origin.x + x, height - 5, origin.z + z);
    expect(shot(landAt(CHAMBERS.ruby.x, TOWER.z) + 2)).not.toBeNull();
    stand(hall.x * STUD, heightOf(0), north(hall.z + 8));
    go(NORTH, 0.2);
    expect(shot(landAt(CHAMBERS.ruby.x, TOWER.z) + 2)).toBeNull();
  });

  it('have the daylight of their shaft fall straight down, on the island in the lake', () => {
    mounted.scene.updateMatrixWorld(true);
    const lamps: THREE.SpotLight[] = [];
    mounted.scene.traverse((o) => { if ((o as THREE.SpotLight).isSpotLight) lamps.push(o as THREE.SpotLight); });
    const [from, to] = [lamps[0], lamps[0].target].map((o) => o.getWorldPosition(new THREE.Vector3()));
    expect(lamps).toHaveLength(1);
    expect([from.x, from.z, to.x, to.z, to.y]).toEqual([TOWER.x * STUD + origin.x, TOWER.z * STUD + origin.z, TOWER.x * STUD + origin.x, TOWER.z * STUD + origin.z, heightOf(LAKE.floor)].map((v) => expect.closeTo(v, 6)));
    expect(from.y).toBeGreaterThan(to.y + 5);
  });

  it('have trees on the hill that stop nobody in the mine, and stop them again once they are outside', () => {
    const trees = (x: number, y: number, z: number) => { stand(x, y, z); go(NORTH, 0.05); return standingSolids('jewel-deeps').length; };
    const [mouth, yard] = [-3.5, 6].map((z) => [(turning.x + 2.5) * STUD, heightOf(0), z] as const);
    expect(HILL_WOODS.tall.length + HILL_WOODS.low.length).toBeGreaterThan(200);
    expect(trees(-30, landAt(-30 / STUD, 0), 0)).toBe(HILL_WOODS.tall.length + HILL_WOODS.low.length);
    expect(trees(hall.x * STUD, heightOf(0), north(hall.z + 8))).toBe(0);
    expect(trees(...mouth)).toBe(0); // (on the way out)
    expect(trees(...yard)).toBeGreaterThan(200);
    expect(trees(...mouth)).toBeGreaterThan(200);
    expect(trees((LAKE.x + 2) * STUD, heightOf(LAKE.floor) + 0.5, TOWER.z * STUD)).toBe(0); // (where the daylight falls in)
  });

  it('have a loose jewel that one gets to and can dig out, by whichever cluster it lies', async () => {
    const at = ({ x, z }: { x: number; z: number }) => ({ x: origin.x + x, z: origin.z + z }), solids = () => solidsIn('jewel-deeps');
    const offered = (from: { x: number; z: number }, to: THREE.Vector3Like) => {
      const camera = new THREE.PerspectiveCamera();
      camera.position.set(from.x, groundYIn('jewel-deeps', from.x, from.z) + EYE_HEIGHT, from.z);
      camera.lookAt(to.x, to.y, to.z);
      camera.updateMatrixWorld();
      return findTarget({ camera, pos: { current: camera.position.clone() } }, game());
    };
    const change = (dug: Partial<Record<Stone, number>>, inventory = {}) => mounted.change(() => useGameStore.setState({ dayCount: 1000, places: { ...game().places, dug }, inventory }));
    for (const jewel of STONES) {
      const room = CHAMBERS[jewel], floor = visitedFloor(room.x + (jewel === 'emerald' ? -15 : jewel === 'diamond' ? 0 : 15), room.z + (jewel === 'diamond' ? 13 : 0));
      // all of the chamber that somebody as broad as the player gets to from the way in
      const CELL = 0.2, start = { x: playersCell(jewel === 'emerald' ? room.x - 15 : jewel === 'diamond' ? room.x : room.x + 15), z: playersCell(jewel === 'diamond' ? room.z + 13 : room.z) };
      function playersCell(studs: number): number { return Math.round(studs * STUD / CELL); }
      const been = new Map([[`${start.x} ${start.z}`, start]]);
      for (const cell of been.values()) {
        for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const next = { x: cell.x + i, z: cell.z + k }, { x, z } = at({ x: next.x * CELL, z: next.z * CELL });
          if (been.has(`${next.x} ${next.z}`) || Math.abs(next.x * CELL / STUD - room.x) > room.rx + 3 || Math.abs(next.z * CELL / STUD - room.z) > room.rz + 3) continue;
          if (groundAt(next.x * CELL, next.z * CELL) !== null && roomFor(within(solids(), x, z, 1), [], x, z, { r: PLAYER_RADIUS, low: floor + 0.5, high: floor + 1.7 })) been.set(`${next.x} ${next.z}`, next);
        }
      }
      const stands = [...been.values()].map((cell) => at({ x: cell.x * CELL, z: cell.z * CELL }));
      expect(stands.length, jewel).toBeGreaterThan(800);
      for (const cluster of CRYSTALS.filter((one) => one.jewel === jewel && spotBy(one))) {
        const spot = spotBy(cluster)!, { x, z } = at(spot), y = spot.y + 0.4, name = `${jewel} ${cluster.x} ${cluster.z}`;
        const day = Array.from({ length: 400 }, (_, i) => i).find((dug) => looseIn(jewel, { dug: { [jewel]: dug } }).by === cluster)!;
        expect(day, name).toBeDefined(); // (each has its turn)
        await change({ [jewel]: day }, { pickaxe: 1 });
        // nothing solid is between it and the eyes of whoever stands before it
        const isSeen = (from: { x: number; z: number }) => [0.3, 0.45, 0.6, 0.75].every((part) => {
          const [mx, mz] = [from.x + (x - from.x) * part, from.z + (z - from.z) * part];
          return roomFor(within(solids(), mx, mz, 1), [], mx, mz, { r: 0.05, low: spot.y + 0.4, high: spot.y + 1.6 * (1 - part) + 0.4 });
        });
        const before = stands.filter((from) => { const far = Math.hypot(from.x - x, from.z - z); return far > 0.8 && far < 2.4 && isSeen(from); });
        expect(before.length, name).toBeGreaterThan(8);
        for (const from of before) expect(offered(from, { x, y, z }), name).toMatchObject({ id: jewel, kind: 'dig', actionable: true });
      }
    }
    await change({});
    const [{ x, z }] = [at(spotBy(looseIn('ruby', game().places).by)!)];
    expect(offered({ x: x + 1, z }, { x, y: heightOf(CHAMBERS.ruby.floor) + 0.4, z })).toMatchObject({ actionable: false, label: 'You need a pickaxe' });
    stand(x - origin.x, landAt(CHAMBERS.ruby.x, CHAMBERS.ruby.z) + 1, z - origin.z);
    go(NORTH, 0.05);
    expect(isBeneath()).toBe(false);
    expect(looseJewels(game())).toEqual([]); // (nobody digs for it from up on the hill)
  });

  it('are walked by others on the floor that the player is on', () => {
    const grid = getNavGrid('jewel-deeps'), spot = [origin.x + hall.x * STUD, origin.z + north(hall.z)] as const;
    stand(hall.x * STUD, heightOf(0), north(hall.z + 8));
    go(NORTH, 0.1);
    grid.recentre(...spot);
    expect(grid.heightAt(...spot)).toBeCloseTo(heightOf(0), 1);
    // From the mouth to every chamber, by the stairs, however the cells happen to lie; and nowhere through the rock. (A window
    // of the grid is too small for all of the mine.)
    const inside = { x: turning.x, z: -4 }, middle = { x: hall.x, z: hall.z + 6 }, shore = { x: LAKE.x, z: LAKE.z + 30 };
    const ways = [
      [inside, middle], [inside, { x: turning.x, z: turning.z }], [turning, { x: CHAMBERS.ruby.x + 8, z: CHAMBERS.ruby.z }], [middle, { x: CHAMBERS.emerald.x - 9, z: CHAMBERS.emerald.z }],
      [middle, shore], [shore, { x: sapphire.x + 8, z: sapphire.z }], [shore, { x: LAKE.x, z: CHAMBERS.diamond.z + 7 }],
    ];
    const isWay = ([from, to]: { x: number; z: number }[], off = 0) => {
      grid.recentre(origin.x, origin.z + 200);
      grid.recentre(origin.x + (from.x + to.x) / 2 * STUD + off, origin.z + (from.z + to.z) / 2 * STUD + off * 0.7);
      return grid.reachable(origin.x + from.x * STUD, origin.z + from.z * STUD, origin.x + to.x * STUD, origin.z + to.z * STUD);
    };
    for (const off of [0, 0.09, 0.17, 0.26, 0.38, 0.46]) expect(ways.map((way) => isWay(way, off)), `${off}`).toEqual(ways.map(() => true));
    expect(isWay([middle, { x: hall.x, z: -90 }])).toBe(false);
    // (in the midst of the rock there is nothing solid: it is told by what is over it and not under it)
    grid.recentre(...spot);
    const deep = [origin.x + (hall.x + 30) * STUD, origin.z + north(-90)] as const, isFree = roomFor(within(solidsIn('jewel-deeps'), ...deep, 2), [], ...deep, { r: 0.6, low: -20, high: 20 });
    expect([isFree, grid.isWalkable(...deep), grid.isWalkable(spot[0] - 6 * STUD, spot[1] - 12 * STUD)]).toEqual([true, false, true]);
    stand(hall.x * STUD, landAt(hall.x, hall.z + 8), north(hall.z + 8));
    go(NORTH, 0.1);
    expect(isBeneath()).toBe(false);
    expect(grid.heightAt(...spot)).toBeCloseTo(landAt(hall.x, hall.z), 0);
  });
});
