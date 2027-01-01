// The map of the place the player is at: which land that is, how far one sees on it, and that it is another one only when something
// on it has changed.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { boxOfPoints, pieceOf, type Land } from '@/lib/land';
import { pictureName } from '@/lib/modelPictures';
import { WORLD_SCALE } from '@/lib/scale';
import { plate, slope } from '@/testing/ground';
import { begin, game } from '@/testing/session';
import { arenaState } from '../arena';
import { STUD } from '../brickwork/blocks';
import { HIDEOUT_AT, hideoutSpot } from '../data/hideouts';
import { INTERIORS, pocketFor } from '../data/interiors';
import { measured } from '../data/modelSizes';
import { ARENA_ORIGIN, ARENA_RADIUS, WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { planOf } from '../challengeGrounds/plan';
import { dungeonState } from '../dungeon';
import { MAZE } from '../gardens/plan';
import { goByFloorOf, mountGround, unmountGround } from '../ground';
import { HOME_REACH } from '../realm/plan';
import { useGameStore } from '../store/gameStore';
import type { PlacedBuilding, ResourceNodeState } from '../types';
import { layWoods, mapHere, wholeOf } from './atlas';

const built = (type: string, x: number, z: number, more: Partial<PlacedBuilding> = {}) => (
  { id: `${type} ${x} ${z}`, type, x, z, rot: 0, hp: 100, maxHp: 100, ...more } as unknown as PlacedBuilding
);
const grows = (x: number, z: number, more: Partial<ResourceNodeState> = {}) => (
  { id: `tree ${x} ${z}`, kind: 'tree', x, z, scale: 1, hp: 3, respawnAt: null, model: '/assets/props/scenery/l243500.glb', ...more } as unknown as ResourceNodeState
);
const land = () => mapHere(game()).land;
const many = ({ built: all }: Land, kind: string) => all.filter((one) => one.kind === kind).length;
/** a flat square of ground, laid for a world round its middle */
const ground = (world: string) => { const { origin: { x, z } } = WORLD_DESTINATION_BY_ID[world]; mountGround(world, new THREE.Group().add(plate(x, 2, z, 30))); };

beforeEach(() => { begin({ nodes: [], buildings: [] }); });
afterEach(() => {
  unmountGround();
  dungeonState.layout = null;
  arenaState.env = null;
});

describe('how far one sees on it', () => {
  it.each([
    ['at the homestead, which one sees all of from its middle', null, 80, 200], ['in one of the worlds', 'template-04', 80, 160], ['at a challenge ground, which is larger', 'challenge-2', 120, 220],
    ['in a place of our own, which is full of small things', 'queens-gardens', 56, 112], ['in the Crypt', 'dungeon', 36, 72],
  ])('goes by the kind of place, and by near or far: %s', (_, destination, near, far) => {
    useGameStore.setState({ destination });
    expect([mapHere(game()).reach, mapHere(game(), 'near').reach, mapHere(game(), 'far').reach]).toEqual([near, near, far]);
    expect(mapHere(game()).middle).toBeUndefined(); // (they are in the middle of it themselves)
  });

  it('is all of it in the arena, whose middle is the middle, whichever they have it at', () => {
    useGameStore.setState({ destination: 'arena' });
    for (const reach of ['near', 'far'] as const) expect(mapHere(game(), reach)).toMatchObject({ reach: ARENA_RADIUS + 8, middle: ARENA_ORIGIN });
  });

  it.each(Object.keys(INTERIORS))('is all of a room to its farthest corner, and little more: %s', (type) => {
    const house = built(type, 10, 10), { x, z } = pocketFor(type, house.id);
    useGameStore.setState({ destination: null, buildings: [house], interior: house.id });
    for (const reach of ['near', 'far'] as const) {
      const { land: room, reach: far, middle } = mapHere(game(), reach), { minX, maxX, minZ, maxZ } = boxOfPoints(room.patches[0].corners);
      expect(middle).toEqual({ x, z });
      const corners = [minX, maxX].flatMap((ex) => [minZ, maxZ].map((ez) => Math.hypot(ex - x, ez - z)));
      expect([Math.max(...corners) < far, far - Math.max(...corners) < 1]).toEqual([true, true]);
    }
  });
});

describe('which land it is', () => {
  it('is the homestead with what grows and is built there now, and nothing of what stands in another world', () => {
    const [walls, towers] = [many(land(), 'wall'), many(land(), 'tower')];
    useGameStore.setState({
      nodes: [grows(20, 0, { scale: 1.5 }), grows(30, 0, { respawnAt: 99 }), grows(1010, 1000, { world: 'template-01' }), grows(5, 5, { kind: 'rock' })],
      buildings: [built('stonewall', 8, 8), built('tower', 1020, 1000, { world: 'template-01' })],
    });
    const wood = land().trees.filter(({ x, z }) => Math.max(Math.abs(x), Math.abs(z)) < HOME_REACH); // (the woods of the open country are past that)
    const [wide, , deep] = measured('scenery/l243500');
    expect(wood).toEqual([{ x: 20, z: 0, r: expect.closeTo((Math.max(wide, deep) / 2) * WORLD_SCALE * 1.5, 6) }]); // (as wide as it is drawn)
    expect(wood[0].r * 2).toBeCloseTo(1.77 * 1.5, 1);
    expect([many(land(), 'wall') - walls, many(land(), 'tower') - towers, land().beyond]).toEqual([1, 0, 'grass']);
  });

  it('has the castle that is raised on their foundation, and what is not finished yet as a site', () => {
    const [walls, sites] = [many(land(), 'wall'), many(land(), 'site')];
    useGameStore.setState({ buildings: [built('stonewall', 8, 8, { built: 0.4 })] });
    expect([many(land(), 'wall') - walls, many(land(), 'site') - sites]).toEqual([0, 1]);
    useGameStore.setState({ keep: { x: 40, z: -30, y: 0, parts: { gate: 'gatehouse' }, built: { gate: 1 } } as never });
    expect(land().patches.some(({ kind, corners }) => kind === 'floor' && boxOfPoints(corners).minX < 40 && boxOfPoints(corners).maxX > 40)).toBe(true);
  });

  it('is a room, for as long as they are in one', () => {
    const hut = built('hut', 10, 10), { x, z } = pocketFor('hut', hut.id);
    useGameStore.setState({ buildings: [hut], interior: hut.id });
    expect([land().beyond, pieceOf(land(), { minX: x - 9, maxX: x + 9, minZ: z - 9, maxZ: z + 9 }).kindAt(x, z)]).toEqual(['none', 'floor']);
    useGameStore.setState({ interior: 'a hut that is gone' });
    expect(land().beyond).toBe('grass');
  });

  it('is the very same as before to whoever comes out of a room, so that it need not be painted again', () => {
    const hut = built('hut', 10, 10);
    useGameStore.setState({ buildings: [hut], nodes: [grows(20, 0)] });
    const outside = land();
    useGameStore.setState({ interior: hut.id });
    const inside = land();
    useGameStore.setState({ interior: null });
    expect([land() === outside, inside === outside]).toEqual([true, false]);
    useGameStore.setState({ interior: hut.id });
    expect(land()).toBe(inside);
  });

  it('is the Crypt as it is laid out, and the arena as it is this time', () => {
    useGameStore.setState({ destination: 'dungeon' });
    expect(land().patches).toEqual([]);
    dungeonState.layout = { rooms: [{ cx: 4200, cz: 4200, halfX: 8, halfZ: 6 }], corridors: [], walls: [], wallStyle: 'mc005' } as never;
    expect(land().patches.map(({ kind }) => kind)).toEqual(['floor']);
    useGameStore.setState({ destination: 'arena' });
    const floor = () => land().patches[0].kind;
    expect(floor()).toBe('earth'); // (before one is chosen)
    arenaState.env = 'snow';
    expect(floor()).toBe('snow');
  });
});

describe('a world', () => {
  const WORLD = 'template-01', { origin } = WORLD_DESTINATION_BY_ID[WORLD];
  const NOTHING = { beyond: 'none', patches: [], trees: [], ways: [], built: [] };
  beforeEach(() => { useGameStore.setState({ destination: WORLD, buildings: [built('tower', origin.x + 9, origin.z, { world: WORLD })] }); });

  it('has nothing on its map before its ground is laid, nor while that of another place still is', () => {
    expect(land()).toEqual(NOTHING);
    ground('template-02');
    expect(land()).toEqual(NOTHING);
  });

  it('is its ground with its roads, what is set out there, and what they have built there', () => {
    ground(WORLD);
    const here = land(), piece = pieceOf(here, { minX: origin.x - 50, maxX: origin.x + 50, minZ: origin.z - 50, maxZ: origin.z + 50 });
    expect([here.beyond, piece.heightAt(origin.x, origin.z), here.ways.length > 0]).toEqual(['grass', 2, true]);
    expect([many(here, 'keep'), here.built.some(({ kind, x, z }) => kind === 'tower' && Math.hypot(x - origin.x - 9, z - origin.z) < 2)]).toEqual([1, true]);
  });

  it('is grass with a road up to a castle at a challenge ground, whose trees make way for the plot they claim there', () => {
    const { x, z } = WORLD_DESTINATION_BY_ID['challenge-3'].origin;
    useGameStore.setState({ destination: 'challenge-3', buildings: [] });
    ground('challenge-3');
    const here = land(), piece = pieceOf(here, { minX: x - 50, maxX: x + 50, minZ: z - 50, maxZ: z + 50 }), [tree] = here.trees.filter((one) => Math.hypot(one.x - x, one.z - z) < 170);
    expect([here.beyond, many(here, 'keep'), piece.kindAt(x + 32, z - 19), piece.kindAt(x + 32, z + 10)]).toEqual(['grass', 1, 'floor', 'grass']);
    // (one road, from the castle to the north as far as the hills)
    expect(Math.max(...here.ways.flatMap(({ line }) => line.map(([, to]) => to))) - z).toBeCloseTo(planOf('challenge-3').foot - 0.6, 1);
    expect(Math.min(...here.ways.flatMap(({ line }) => line.map(([, to]) => to))) - z).toBeLessThan(-250);
    expect(land()).toBe(here);
    useGameStore.setState({ claimedWorlds: { 'challenge-3': { x: tree.x, z: tree.z, groundY: 0 } } });
    expect(land().trees).not.toContainEqual(tree);
    expect(land().trees.length).toBeGreaterThan(here.trees.length - 20);
  });

  it('is as its bricks lie, if it is a place of our own', () => {
    const garden = WORLD_DESTINATION_BY_ID['queens-gardens'].origin, maze = { x: garden.x + MAZE.x * STUD, z: garden.z + MAZE.z * STUD };
    useGameStore.setState({ destination: 'queens-gardens', buildings: [] });
    ground('queens-gardens');
    expect(pieceOf(land(), { minX: maze.x - 5, maxX: maze.x + 5, minZ: maze.z - 5, maxZ: maze.z + 5 }).kindAt(maze.x, maze.z)).toBe('hedge');
  });

  it('is the hill to whoever stands on it, and the mine to whoever is down in that', () => {
    const { x, z } = WORLD_DESTINATION_BY_ID['jewel-deeps'].origin, at = (y: number) => { goByFloorOf(x + 5, y, z); return land().beyond; };
    useGameStore.setState({ destination: 'jewel-deeps', buildings: [] });
    mountGround('jewel-deeps', new THREE.Group().add(plate(x, -4, z, 30)), new THREE.Group().add(slope(x - 10, x + 30, z - 30, z + 30, 10)));
    expect([at(10), at(-4), at(10)]).toEqual(['grass', 'rock', 'grass']);
  });

  it('goes on as what lies all round it, grass or snow', () => {
    ground(WORLD);
    const [meadow] = [plate(origin.x, 2, origin.z, 30)], [mesh] = meadow.children as THREE.Mesh[];
    mesh.material = new THREE.MeshStandardMaterial({ name: pictureName(188), map: new THREE.DataTexture(new Uint8Array(4), 1, 1) });
    mountGround(WORLD, meadow);
    expect(land().beyond).toBe('snow');
  });

  it('has the camp of a band only once somebody has found it, and what is left of one that was beaten down before that', () => {
    const [there] = Object.keys(HIDEOUT_AT), { id } = HIDEOUT_AT[there], { x, z } = hideoutSpot(HIDEOUT_AT[there]);
    const at = (kinds: string[]) => land().built.filter((one) => kinds.includes(one.kind) && Math.hypot(one.x - x, one.z - z) < 20).length;
    const band = (strength: number, scouted: boolean) => ({ hideouts: [{ destination: there, strength, scouted, burntUntil: 0, lastGrowthDay: 0 }] });
    ground(there);
    const site = { id, world: there, x, z, y: 2, layout: 'stronghold', parts: { gate: 'gatehouse' }, built: { gate: 1 } };
    useGameStore.setState({ destination: there, buildings: [], sites: [site] as never, ...band(3, false) });
    const seen = [at(['tent']), at(['gate'])];
    useGameStore.setState(band(3, true));
    seen.push(at(['tent']), at(['gate']));
    useGameStore.setState(band(0, false)); // (its men are gone, and with them their tents)
    seen.push(at(['tent']), at(['gate']));
    expect(seen).toEqual([0, 0, 3, 1, 0, 1]);
  });

  it('has its own woods, once they stand, and no others', () => {
    ground(WORLD);
    const trees = () => land().trees.filter(({ r }) => r === 1.25);
    layWoods('template-02', [{ x: 1, z: 2, r: 1.25 }]);
    expect(trees()).toEqual([]);
    layWoods(WORLD, [{ x: 10, z: -20, r: 1.25 }]);
    expect(trees()).toEqual([{ x: origin.x + 10, z: origin.z - 20, r: 1.25 }]);
  });
});

describe('all of a place', () => {
  const whole = (destination: string | null) => { useGameStore.setState({ destination }); return wholeOf(mapHere(game(), 'far'), destination); };
  const round = (x: number, z: number, half: number) => ({ minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half });

  it('is at home as far as one can go, and the ring with its walls in the arena', () => {
    expect([whole(null), whole('arena')]).toEqual([round(0, 0, 200), round(ARENA_ORIGIN.x, ARENA_ORIGIN.z, ARENA_RADIUS + 8)]);
  });

  it('is the land that has been laid, to its edges, and before that a piece round its middle', () => {
    for (const world of ['template-01', 'challenge-2', 'queens-gardens']) {
      const { x, z } = WORLD_DESTINATION_BY_ID[world].origin;
      expect(whole(world)).toEqual(round(x, z, 100));
      ground(world); // (a plate that reaches 30 m from its middle)
      const { minX, maxX, minZ, maxZ } = whole(world);
      for (const far of [x - minX, maxX - x, z - minZ, maxZ - z]) expect([world, Math.abs(far - 30) <= 2]).toEqual([world, true]);
      unmountGround();
    }
  });

  it('is the mine for whoever is down in it, and the hill for whoever is on it', () => {
    const { x, z } = WORLD_DESTINATION_BY_ID['jewel-deeps'].origin, wide = (y: number) => { goByFloorOf(x + 5, y, z); const { minX, maxX } = whole('jewel-deeps'); return Math.round(maxX - minX); };
    mountGround('jewel-deeps', new THREE.Group().add(plate(x, -4, z, 60)), new THREE.Group().add(slope(x - 60, x + 60, z - 60, z + 60, 10)));
    expect([wide(10), wide(-4)]).toEqual([122, Math.round(215 * STUD)]); // (what has been surveyed has a hem of a meter)
  });

  it('is all rooms of the Crypt, and a little more', () => {
    dungeonState.layout = { rooms: [{ cx: 4200, cz: 4200, halfX: 8, halfZ: 6 }, { cx: 4240, cz: 4190, halfX: 5, halfZ: 5 }], corridors: [], walls: [], wallStyle: 'mc005' } as never;
    expect(whole('dungeon')).toEqual({ minX: 4184, maxX: 4253, minZ: 4177, maxZ: 4214 });
    dungeonState.layout = null;
    expect(whole('dungeon')).toEqual(round(4200, 4200, 100));
  });
});

describe('the same map', () => {
  it('is handed out for as long as nothing on it is another', () => {
    useGameStore.setState({ nodes: [grows(20, 0), grows(5, 50)] });
    const first = land();
    useGameStore.setState((st) => ({ inventory: { ...st.inventory, gold: 5 }, buildings: [...st.buildings], timeOfDay: 0.3 }));
    expect(land()).toBe(first);
    expect(mapHere(game(), 'far').land).toBe(first);
  });

  it('is there again for whoever comes back up out of a mine, or down into it', () => {
    const { x, z } = WORLD_DESTINATION_BY_ID['jewel-deeps'].origin, at = (y: number) => { goByFloorOf(x + 5, y, z); return land(); };
    useGameStore.setState({ destination: 'jewel-deeps' });
    mountGround('jewel-deeps', new THREE.Group().add(plate(x, -4, z, 30)), new THREE.Group().add(slope(x - 10, x + 30, z - 30, z + 30, 10)));
    const [hill, mine] = [at(10), at(-4)];
    expect([hill === mine, at(10) === hill, at(-4) === mine]).toEqual([false, true, true]);
  });

  it('is another once a tree is felled, a piece is set or finished, land is bought or dug', () => {
    useGameStore.setState({ nodes: [grows(20, 0), grows(5, 50)], buildings: [] });
    const lands = [land()], after = (changes: object) => { useGameStore.setState(changes); lands.push(land()); };
    after({ nodes: [grows(20, 0, { respawnAt: 5 }), grows(5, 50)] });
    after({ buildings: [built('hut', 8, 8, { built: 0.5 })] });
    after({ buildings: [built('hut', 8, 8)] });
    after({ landTier: game().landTier + 1 });
    after({ waterworks: [{ id: 'moat', x: -60, z: -20, halfX: 6, halfZ: 2 }] });
    expect(new Set(lands).size).toBe(6);
    expect(land()).toBe(lands[5]);
  });
});
