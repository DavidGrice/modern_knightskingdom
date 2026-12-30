// The castles, walls and the bridge of the eight worlds, as one comes to them: along the road, over the drawbridge, through the
// gate and up to the throne, and over the river.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ownToWorld, worldToOwn } from '@/lib/math';
import { meshesOf } from '@/lib/meshesOf';
import { standUpright } from '@/lib/obj/standUpright';
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import { hasFile, loadGlb } from '@/testing/assets';
import { block, plate } from '@/testing/ground';
import { worldEnv } from '../env';
import { mountGround, unmountGround } from '../ground';
import { collide } from '../playerPhysics/collide';
import { floorUnder } from '../playerPhysics/floor';
import { within } from '../solidGeometry';
import { solidsIn } from '../solids';
import { useGameStore } from '../store/gameStore';
import { PLATE_THICK, PLATES, ROADS, SET_ANEW } from './bakes';
import { CLAIM_RADIUS } from './buildables';
import { CASTLE_AT, CASTLES, RIVAL_WALLS, RIVAL_WALLS_AT, RIVER_BRIDGE, RIVER_BRIDGE_AT, type CastleWorld, type Footing } from './castles';
import { isMade, MODELS, sizeOf, type SetDown } from './dressing';
import { BANNER_WATCH, CEDRICS_BANNER } from './finds';
import { placesIn, WORLD_DESTINATION_BY_ID } from './worlds';

const st = () => useGameStore.getState();
const NOTHING = { destination: null, buildings: [], nodes: [], completedQuests: [], hideouts: [], claimedWorlds: {}, alliance: null, defeatedCedric: false };
const CASTLE_WORLDS = Object.keys(CASTLE_AT) as CastleWorld[];
/** the height of the grass */
const GRASS = 10;

/** the plates of a world's road, where they lie: the middle of each, and how high its top is (metres) */
function roadOf(world: string) {
  const { origin, worldScale = 1 } = WORLD_DESTINATION_BY_ID[world], { ground, laid } = ROADS[world] ?? { ground: 0, laid: [] };
  return laid.map(({ kind, x, z }) => ({
    x: origin.x + x * worldScale, z: origin.z + z * worldScale, top: GRASS + (ground - PLATES[world][kind].at[1] + PLATE_THICK) * worldScale,
  }));
}
const HALF_PLATE = 128 * UNIT;

/** goes to a world: level grass, and its road */
function visit({ world, x, z }: Footing): void {
  const ground = new THREE.Group().add(plate(x, GRASS, z, 90), ...roadOf(world).map((of) => block(of.x, of.z, HALF_PLATE, HALF_PLATE, of.top, GRASS)));
  useGameStore.setState({ destination: world });
  mountGround(world, ground);
}

/** A walk straight on, from one spot to another that are told from a footing in units, the first no higher `up` than that, their feet following the floor as they do in the
 *  game (player physics: a little late up a step, and down at once). Where it ends, and how high they come on the way. */
function walk(from: Footing, u: number, start: number, end: number, riding = false, up = 0.2) {
  let { x, z } = ownToWorld(from, u * UNIT, start * UNIT), high = -Infinity;
  let { y } = floorUnder(st(), x, z, GRASS + up, riding);
  const way = ownToWorld({ x: 0, z: 0, turn: from.turn }, 0, 0.07 * Math.sign(end - start));
  for (let gone = Math.abs(end - start) * UNIT; gone > 0; gone -= 0.07) {
    ({ nx: x, nz: z } = collide(st(), riding, { x, y, z }, x + way.x, z + way.z));
    const floor = floorUnder(st(), x, z, y, riding).y;
    y = floor > y ? y + (floor - y) * 0.2 : floor;
    high = Math.max(high, y);
  }
  const own = worldToOwn(from, x, z);
  return { u: own.u / UNIT, v: own.v / UNIT, y, high };
}

beforeEach(() => {
  useGameStore.setState(NOTHING);
  worldEnv.time = 0.5;
});
afterEach(() => {
  useGameStore.setState(NOTHING);
  unmountGround();
});

describe.each(CASTLE_WORLDS)('the castle of %s', (world) => {
  const at = CASTLE_AT[world];

  it('lets whoever comes along the road in, on foot and on horseback, up to the throne', () => {
    useGameStore.setState({ alliance: 'cedric' }); // (Cedric's is open to his men)
    visit(at);
    for (const u of [0, 12, -12]) {
      for (const riding of [false, true]) {
        const { v, y } = walk(at, u, 100, -300, riding), who = `${u}, ${riding ? 'riding' : 'on foot'}`;
        expect(v, who).toBeLessThan(-150); // the throne stops them, before the wall behind it does
        expect(v, who).toBeGreaterThan(-175);
        expect((y - GRASS) / UNIT, who).toBeCloseTo(61, 0); // the hill, and the floor of the hall
      }
    }
    const out = walk(at, 0, -150, 100, false, 3);
    expect(out.v, 'and out again').toBeGreaterThan(95);
    expect(out.high - GRASS).toBeGreaterThan(2);
  });

  it('lets nobody up by the road while it is shut, nor through its walls', () => {
    worldEnv.time = 0.95;
    visit(at);
    // (where its bridge lay there is a way through beneath the keep, between the two halves of the hill, too low for a rider)
    const under = walk(at, 0, 100, -300), rider = walk(at, 0, 100, -300, true);
    expect([under.v < -290, under.high < GRASS + 0.5]).toEqual([true, true]);
    expect([rider.v > -110, rider.high < GRASS + 0.5]).toEqual([true, true]);
    worldEnv.time = 0.5;
    useGameStore.setState({ alliance: 'cedric' });
    for (const [u, start, end] of [[120, 100, -200], [-120, 100, -200], [0, -400, -200]]) {
      const { high } = walk(at, u, start, end);
      expect(high - GRASS, `from ${u}, ${start}`).toBeLessThan(1);
    }
  });

  it('stands on ground of its own: clear of every place, and of the plot that one may claim there', () => {
    const mine = solidsIn(world).filter((s) => {
      const { u, v } = worldToOwn(at, s.x, s.z);
      return Math.abs(u) < 300 * UNIT && v < 10 * UNIT && v > -300 * UNIT;
    });
    expect(mine.length).toBeGreaterThanOrEqual(CASTLES[world](true).length);
    for (const [name, spot] of Object.entries(placesIn(world))) {
      if (name !== 'castle') expect(within(mine, spot.x, spot.z, name === 'plot' ? CLAIM_RADIUS : 2), name).toEqual([]);
    }
  });

  it('has its hill and its keep where the road leads, as wide as the walls about it, and all it has within a stone’s throw', () => {
    const [hill, keep, ...rest] = CASTLES[world](true);
    expect([hill.what, keep.what]).toEqual(['castleHill', 'castleKeep']);
    // the end of the drawbridge is at the footing
    expect(hill.z + MODELS.castleHill.size[2] / 2).toBeCloseTo(0, 1);
    expect(keep.y).toBeLessThan(MODELS.castleHill.size[1]);
    for (const { what, x, z } of rest) expect(Math.hypot(x - hill.x, z - hill.z), what).toBeLessThan(13);
  });
});

describe("Cedric's castle", () => {
  it('has a tower on each corner of the hill, the way in free between them', () => {
    const towers = CASTLES['template-05'](true).filter(({ what }) => /Tower$/.test(what));
    expect(towers.map(({ x, z }) => [Math.sign(x), z < -140 * UNIT]).sort()).toEqual([[-1, false], [-1, true], [1, false], [1, true]]);
    for (const { what, x } of towers) expect(Math.abs(x) - MODELS[what as 'plainTower'].size[0] / 2, what).toBeGreaterThan(1.5);
  });

  it('has walls that stand apart from it, joined at their corners, and nobody within', () => {
    visit(RIVAL_WALLS_AT);
    const mine = solidsIn('template-05').filter((s) => Math.hypot(s.x - RIVAL_WALLS_AT.x, s.z - RIVAL_WALLS_AT.z) < 12);
    expect(mine).toHaveLength(RIVAL_WALLS.length + CEDRICS_BANNER.length);
    // one can walk in from the open side, and is stopped by the wall opposite, or by the pole of Cedric's banner
    const { v, high } = walk(RIVAL_WALLS_AT, 40, -250, 250), pole = walk(RIVAL_WALLS_AT, 0, -250, 250);
    expect([v > 40 && v < 90, high < GRASS + 1, pole.v > -40 && pole.v < -16]).toEqual([true, true, true]);
    // the two who stand by it come to their places from outside
    for (const { x, z } of BANNER_WATCH) {
      const { u, v: ahead } = worldToOwn(RIVAL_WALLS_AT, x, z), there = walk(RIVAL_WALLS_AT, u / UNIT, -250, ahead / UNIT);
      expect([Math.abs(there.u * UNIT - u) < 0.1, Math.abs(there.v * UNIT - ahead) < 0.1, there.high < GRASS + 1]).toEqual([true, true, true]);
    }
    for (const [name, spot] of Object.entries(placesIn('template-05'))) {
      if (name !== 'walls') expect(within(mine, spot.x, spot.z, name === 'plot' ? CLAIM_RADIUS : 2), name).toEqual([]);
    }
  });
});

describe('the bridge at the River Landing', () => {
  /** how far it is over the river, in units */
  const OVER = -352;

  it('takes one from one road to the other, on foot and on horseback, and back', () => {
    visit(RIVER_BRIDGE_AT);
    for (const u of [0, 9, -9]) {
      for (const riding of [false, true]) {
        const there = walk(RIVER_BRIDGE_AT, u, 150, OVER - 150, riding), back = walk(RIVER_BRIDGE_AT, u, OVER - 100, 150, riding), who = `${u}, ${riding ? 'riding' : 'on foot'}`;
        expect([there.v < OVER - 140, back.v > 140], who).toEqual([true, true]);
        for (const { y, high } of [there, back]) {
          expect(high - GRASS, who).toBeGreaterThan(1);
          expect(y - GRASS, who).toBeCloseTo(roadOf('template-03')[0].top - GRASS, 3);
        }
      }
    }
  });

  it('is one deck from bank to bank', () => {
    const [near, far] = RIVER_BRIDGE.filter(({ what }) => what === 'riverBridge'), steps = 8 * UNIT; // (at the end of either)
    expect(near.z - far.z).toBeCloseTo(MODELS.riverBridge.size[2] - 2 * steps, 6);
    expect(far.y).toBe(near.y);
    expect(Math.cos(far.yaw! - near.yaw!)).toBeCloseTo(-1, 9);
    // on posts that stand in the river, under either half and where they meet
    const posts = RIVER_BRIDGE.filter(({ what }) => what === 'post');
    expect(new Set(posts.map(({ z }) => Math.round(z / UNIT)))).toEqual(new Set([-112, OVER / 2, OVER + 112]));
    for (const { y } of posts) expect(y! + sizeOf('post')[1]).toBeCloseTo(near.y!, 6);
  });
});

describe.each(Object.keys(ROADS))('the road of %s', (world) => {
  const { laid } = ROADS[world], long = 2 * HALF_PLATE, road = roadOf(world);

  it('is laid plate to plate, none on another', () => {
    const beside = road.map((a) => road.filter((b) => a !== b && Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - long) < 0.01).length);
    for (const a of road) {
      for (const b of road) if (a !== b) expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z))).toBeGreaterThan(long - 0.01);
    }
    expect(Math.min(...beside)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...beside)).toBeLessThanOrEqual(2);
  });

  it('goes on from each plate where the next one begins', () => {
    /** which sides of a plate the road leads over: north, west, south, east, as it turns to the left */
    const SIDES = [[0, -1], [-1, 0], [0, 1], [1, 0]], over = { straight: [0, 2], corner: [0, 3] };
    const ends = laid.flatMap(({ kind, quarters }, i) => over[kind as 'corner'].map((side) => {
      const [dx, dz] = SIDES[(side + quarters) % 4];
      return { x: road[i].x + dx * HALF_PLATE, z: road[i].z + dz * HALF_PLATE };
    }));
    const loose = ends.filter((a) => !ends.some((b) => a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 0.02));
    expect(loose).toHaveLength(world === 'template-03' ? 4 : 2); // (one road on either side of the river)
    const { x, z } = world === 'template-03' ? RIVER_BRIDGE_AT : CASTLE_AT[world as CastleWorld];
    expect(loose.filter((end) => Math.hypot(end.x - x, end.z - z) < 0.7)).toHaveLength(1);
  });
});

describe.skipIf(!hasFile('/assets/worlds/template-01.glb'))('what is set down anew, beside the landscapes it was taken out of (this machine only)', () => {
  type Corner = readonly [x: number, up: number, z: number];
  /** the corners of what was taken out of a landscape, in units from a footing and from the lowest of them */
  async function takenOut(world: string, what: string, at: Footing): Promise<Corner[]> {
    const { origin, middle = [0, 0, 0] } = WORLD_DESTINATION_BY_ID[world], meshes = meshesOf(await loadGlb(`/assets/worlds/${world}.glb`));
    const corners = SET_ANEW[world][what].flatMap(([of, first, count]) => {
      const { position } = meshes[of].geometry.attributes;
      return Array.from({ length: 3 * count }, (_, i): Corner => {
        const k = 3 * first + i, x = middle[0] - position.getX(k), z = position.getZ(k) - middle[2];
        const { u, v } = worldToOwn(at, origin.x + x * WORLD_SCALE, origin.z + z * WORLD_SCALE);
        return [u / WORLD_SCALE, -position.getY(k), v / WORLD_SCALE];
      });
    });
    const lowest = corners.reduce((low, [, up]) => Math.min(low, up), Infinity);
    return corners.map(([x, up, z]) => [x, up - lowest, z]);
  }
  /** ...and of a thing as it is set down */
  async function setDown({ what, x, y = 0, z, yaw = 0 }: SetDown): Promise<Corner[]> {
    const { model } = MODELS[what as keyof typeof MODELS], thing = new THREE.Group().add(standUpright('', await loadGlb(model)));
    thing.rotation.y = yaw;
    thing.position.set(x, y, z);
    thing.updateMatrixWorld(true);
    const at = new THREE.Vector3();
    return meshesOf(thing).flatMap((mesh) => Array.from({ length: mesh.geometry.attributes.position.count }, (_, i): Corner => {
      at.fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(mesh.matrixWorld).divideScalar(UNIT);
      return [at.x, at.y, at.z];
    }));
  }
  /** the share of `corners` that have one of the `others` beside them, a brick's studs higher or lower at the most */
  function share(corners: Corner[], others: Corner[]): number {
    const cells = new Map<string, Corner[]>(), cell = (n: number) => Math.floor(n / 2);
    for (const c of others) { const at = `${cell(c[0])} ${cell(c[2])}`; cells.set(at, [...cells.get(at) ?? [], c]); }
    const near = ([x, up, z]: Corner) => [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => (
      cells.get(`${cell(x) + i} ${cell(z) + j}`)?.some((c) => Math.abs(c[0] - x) < 1 && Math.abs(c[2] - z) < 1 && Math.abs(c[1] - up) < 2))));
    return corners.filter(near).length / corners.length;
  }

  it.each([
    ...CASTLE_WORLDS.map((world) => [world, 'the castle', CASTLE_AT[world], CASTLES[world](true)] as const),
    ['template-05', 'the walls', RIVAL_WALLS_AT, RIVAL_WALLS] as const,
  ])('is where the original has it, turned as it is there: %s, %s', async (world, what, at, of) => {
    const there = await takenOut(world, what, at);
    for (const thing of of) {
      if (isMade(thing.what)) continue;
      // (the landscapes have a barrel and a chest of another make)
      expect(share(await setDown(thing), there), thing.what).toBeGreaterThan(thing.what === 'barrel' ? 0.8 : thing.what === 'chest' ? 0.3 : 0.99);
    }
  }, 60000);
});
