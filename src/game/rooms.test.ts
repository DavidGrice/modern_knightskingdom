// A walk through every room one can go into, among what stands there.
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { roomSolids } from './fixedSolids';
import { MADE, MODELS } from './data/dressing';
import { INTERIORS, KEEP_OFF_WALLS, WALLS_OUT, enterSpawnFor, pocketFor } from './data/interiors';
import { INTERIOR_RESIDENTS } from './data/npcs';
import { KEEP_CHEST_POS, KEEP_INTERIOR, KEEP_THRONE_POS, PLAYER_RADIUS } from './data/world';
import { yawTo } from './facing';
import { findTarget } from './interaction/findTarget';
import { collide } from './playerPhysics/collide';
import { floorHeightAt } from './playerPhysics/floor';
import { useGameStore } from './store/gameStore';
import type { PlacedBuilding } from './types';
import { wrapAngle } from '@/lib/math';

const st = () => useGameStore.getState();
afterEach(() => useGameStore.setState({ buildings: [], interior: null }));

/** goes in by the door of a building of this type */
function goIn(type: string) {
  const building = { id: 'b901', type, x: 0, z: 0, rot: 0 } as PlacedBuilding;
  useGameStore.setState({ buildings: [building], interior: building.id, destination: null });
  const pocket = pocketFor(type, building.id);
  return { pocket, door: enterSpawnFor(INTERIORS[type], pocket) };
}
/** the spot a step to (x, z) ends at, the feet `y` above the floor before it */
const step = (x: number, z: number, y = 0) => { const { nx, nz } = collide(st(), false, { x, y, z }, x, z); return [nx, nz]; };
const free = (x: number, z: number) => { const [nx, nz] = step(x, z); return Math.hypot(nx - x, nz - z) < 1e-9; };
/** what E does there */
const offered = (x: number, z: number) => findTarget({ camera: new THREE.PerspectiveCamera(), pos: { current: new THREE.Vector3(x, 1.6, z) } }, st())!;

const STEP = 0.1;
/** everywhere one can walk to from the door */
function walkFrom({ x, z }: { x: number; z: number }) {
  const seen = new Set(['0,0']), spots: [x: number, z: number][] = [], next: [number, number][] = [[0, 0]];
  while (next.length) {
    const [i, k] = next.pop()!;
    spots.push([x + i * STEP, z + k * STEP]);
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const key = `${i + di},${k + dk}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (free(x + (i + di) * STEP, z + (k + dk) * STEP)) next.push([i + di, k + dk]);
    }
  }
  return spots;
}

describe('the rooms', () => {
  it('let whoever comes in walk about, up to whoever keeps them and whatever is to be done there, and out again', () => {
    for (const [type, def] of Object.entries(INTERIORS)) {
      const { door } = goIn(type);
      expect(free(door.x, door.z), type).toBe(true);
      expect(offered(door.x, door.z).kind, type).toBe('interior_exit');
      const spots = walkFrom(door), kinds = new Set(spots.map(([x, z]) => offered(x, z).kind));
      expect([...kinds].sort(), type).toEqual(
        type === 'keep' ? ['chest', 'collect_taxes', 'interior_exit'] : INTERIOR_RESIDENTS[type] ? ['interior_exit', 'npc'] : ['interior_exit'],
      );
      // most of the floor is left to them
      const floor = 4 * (def.halfX - KEEP_OFF_WALLS) * (def.halfZ - KEEP_OFF_WALLS);
      expect(spots.length * STEP * STEP / floor, type).toBeGreaterThan(0.5);
    }
  });

  it('have what is solid where it stands, and only while one is in there', () => {
    expect(roomSolids(st())).toEqual([]);
    const { pocket } = goIn('storehouse'), solids = roomSolids(st());
    expect(solids).toHaveLength(INTERIORS.storehouse.furniture.length);
    expect(solids[0]).toEqual({ kind: 'box', x: pocket.x - 2.05, z: pocket.z - 2.4, hx: MODELS.crate.size[0] / 2, hz: MODELS.crate.size[2] / 2, yaw: 0, top: MODELS.crate.size[1] });
    expect(roomSolids(st())).toBe(solids); // (looked at by every step: made once)
    useGameStore.setState({ interior: null });
    expect(roomSolids(st())).toEqual([]);
    goIn('tower');
    expect(roomSolids(st())).toHaveLength(INTERIORS.tower.furniture.length);
  });

  it('have what is turned as solid as it is turned: the vault’s chest across from the door lies along the wall', () => {
    const { pocket: { x, z } } = goIn('oc6098b3');
    expect(INTERIORS.oc6098b3.furniture[0]).toMatchObject({ what: 'chest', x: 0.7, z: 1.6, yaw: Math.PI / 2 });
    expect([free(x + 0.7, z + 0.7), free(x - 0.5, z + 0.9)]).toEqual([true, false]);
  });
});

describe('the way in', () => {
  it('is offered to whoever walks up to a building, on every side of it and however it is turned', () => {
    for (const [type, { doorLabel }] of Object.entries(INTERIORS)) {
      if (type === 'keep') continue; // (a castle with a yard, and gates to it)
      for (const rot of [0, 1] as const) {
        useGameStore.setState({ buildings: [{ id: 'b901', type, x: 40, z: -60, rot, built: 1 } as PlacedBuilding], interior: null, destination: null });
        for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          // from 12 m off, straight ahead, until it stops them
          let [x, z] = [40 + Math.sin(yaw) * 12, -60 + Math.cos(yaw) * 12];
          for (let k = 0; k < 120; k++) {
            const { nx, nz } = collide(st(), false, { x, y: 0, z }, x - Math.sin(yaw) * 0.1, z - Math.cos(yaw) * 0.1);
            if (Math.hypot(nx - x, nz - z) < 0.05) break;
            [x, z] = [nx, nz];
          }
          const camera = new THREE.PerspectiveCamera();
          camera.position.set(x, 1.6, z);
          camera.rotation.set(0, yaw, 0, 'YXZ');
          camera.updateMatrixWorld(true);
          const target = findTarget({ camera, pos: { current: camera.position } }, st());
          expect([target?.kind, target?.label], `${type} turned ${rot}, looking ${yaw}`).toEqual(['interior_enter', `Enter ${doorLabel}`]);
        }
      }
    }
  });
});

describe('the great hall', () => {
  const middle = { x: KEEP_INTERIOR.x, z: KEEP_INTERIOR.z };

  it('has a dais one goes up without a jump, and the throne stops them there', () => {
    goIn('keep');
    const { x, z } = KEEP_THRONE_POS, edge = middle.z + KEEP_INTERIOR.halfZ + WALLS_OUT - MADE.dais[2];
    expect(floorHeightAt(st(), x, edge - 0.5, 0)).toBe(0);
    expect(step(x, edge + 0.2)).toEqual([x, edge + 0.2]);
    expect(floorHeightAt(st(), x, edge + 0.2, 0)).toBe(MADE.dais[1]);
    // the throne's front, a shoulder's breadth before it
    const [, stop] = step(x, z - 0.1, MADE.dais[1]);
    expect(stop).toBeCloseTo(z - MODELS.throne.size[2] / 2 - PLAYER_RADIUS, 6);
  });

  it('has a table nobody walks through, and a bench beside it that one can step onto', () => {
    goIn('keep');
    const table = INTERIORS.keep.furniture.find((s) => s.what === 'table')!, bench = INTERIORS.keep.furniture.find((s) => s.what === 'bench')!;
    expect(free(middle.x + table.x, middle.z + table.z)).toBe(false);
    expect(free(middle.x + bench.x - 0.11, middle.z + bench.z)).toBe(true);
    expect(floorHeightAt(st(), middle.x + bench.x - 0.11, middle.z + bench.z, 0)).toBe(MADE.bench[1]);
  });

  it('offers whichever is nearer, the chest or the throne', () => {
    goIn('keep');
    const [chest, throne] = [KEEP_CHEST_POS, KEEP_THRONE_POS], way = { x: chest.x - throne.x, z: chest.z - throne.z };
    // half way between them both are in reach
    expect(offered(throne.x + way.x * 0.49, throne.z + way.z * 0.49).kind).toBe('collect_taxes');
    expect(offered(throne.x + way.x * 0.51, throne.z + way.z * 0.51).kind).toBe('chest');
  });

  it('shows whoever comes in both of them, one to either side of what they look at', () => {
    const { door } = goIn('keep');
    const [toChest, toThrone] = [KEEP_CHEST_POS, KEEP_THRONE_POS].map((at) => Math.abs(wrapAngle(yawTo(door, at) - door.yaw)) * 180 / Math.PI);
    expect(toThrone).toBeLessThan(1);
    expect(toChest).toBeLessThan(48); // (the widest window shows 53 degrees to either side)
  });

  it('lets one jump onto a chest, and stand on it', () => {
    goIn('keep');
    const { x, z } = KEEP_CHEST_POS, top = MODELS.chest.size[1];
    expect(free(x - 0.6, z)).toBe(false);
    expect(step(x - 0.6, z, top - 0.5)).toEqual([x - 0.6, z]);
    expect(floorHeightAt(st(), x - 0.6, z, top - 0.5)).toBe(top);
    // (not by walking up to it)
    expect(floorHeightAt(st(), x - 0.6, z, 0)).toBe(0);
  });
});
