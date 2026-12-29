// How solid a thing is found to be from its triangles (solids.ts), of things that are made for it here: eight units to a
// stud, as the models' files have them.
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { FlameMaterial } from '@/lib/flames';
import { CELL, type CellBox } from '@/game/data/shapes';

vi.mock('@/lib/cloth', () => ({ isCloth: (thing: THREE.Object3D) => thing.name === 'a flag' }));
const { solidOf } = await import('./solids');

/** a hollow box from corner to corner, with thin walls */
function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, material?: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), material);
}
/** ...open below, as a brick is */
function brick(...ends: Parameters<typeof box>): THREE.Mesh {
  const mesh = box(...ends), sides = Array.from(mesh.geometry.index!.array);
  mesh.geometry.setIndex([...sides.slice(0, 18), ...sides.slice(24)]); // (its third pair of sides is the top and the underside)
  return mesh;
}
function group(name: string, ...of: THREE.Object3D[]): THREE.Group {
  const all = new THREE.Group();
  all.name = name;
  return all.add(...of);
}

/** boxes of cells, in the units of the thing */
const told = (boxes: readonly CellBox[], [fx, fz]: readonly [number, number]) => boxes.map((cells) => cells.map((cell, i) => (
  +((i % 3 === 0 ? fx : i % 3 === 2 ? fz : 0) + cell * CELL[i % 3]).toFixed(3) + 0
)));
const solid = (thing: THREE.Object3D) => { const { from, solid: boxes } = solidOf(thing); return told(boxes, from); };
const holds = (boxes: number[][], x: number, y: number, z: number) => (
  boxes.some(([x0, y0, z0, x1, y1, z1]) => x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1)
);

describe('what is solid of a thing', () => {
  it('is all of a box, though it has thin walls and nothing in it, wherever its sides are', () => {
    expect(solid(box(-16, 0, -16, 16, 32, 16))).toEqual([[-16, 0, -16, 16, 32, 16]]);
    expect(solid(box(-15, 0, -17.5, 17, 32, 10.5))).toEqual([[-15, 0, -17.5, 17, 32, 10.5]]);
    expect(solid(brick(-16, 0, -16, 16, 32, 16))).toEqual([[-16, 0, -16, 16, 32, 16]]); // (it stands on the ground)
  });

  it('is an arch with its way through', () => {
    const arch = solid(group('', box(-24, 0, -4, -16, 32, 4), box(16, 0, -4, 24, 32, 4), box(-24, 32, -4, 24, 41.6, 4)));
    for (const x of [-20, 20]) expect(holds(arch, x, 10, 0), `a post, ${x}`).toBe(true);
    for (const x of [-12, 0, 12]) for (const y of [2, 16, 30]) expect(holds(arch, x, y, 0), `the way through, ${x} ${y}`).toBe(false);
    expect(holds(arch, 0, 36, 0), 'the stone over it').toBe(true);
    expect(arch.length).toBeLessThanOrEqual(3);
  });

  it('is a brick up in the air with its underside filled, but not a hall with the roof on it', () => {
    const up = solid(group('', box(-4, 0, -4, 4, 32, 4), brick(-16, 32, -16, 16, 41.6, 16)));
    expect(holds(up, 12, 36, 12)).toBe(true);
    expect(holds(up, 12, 20, 12)).toBe(false);
    const wall = (x: number) => box(x, 0, -40, x + 4, 32, 40), hall = solid(group('', wall(-40), wall(36), brick(-40, 32, -40, 40, 64, 40)));
    expect([[0, 16, 0], [0, 48, 0], [0, 62.5, 0]].map(([x, y, z]) => holds(hall, x, y, z))).toEqual([false, false, true]);
  });

  it('is the floor of a room up to where whoever is in it could get out, or has no room any more, if it is to be built', () => {
    // four studs by four, with a gap from the ground up in the wall before it: 15 plates high, or 5; and so many of these are
    // floor in the end
    const room = (unit: number, gap: number, high: number, ...roof: THREE.Mesh[]) => {
      const thing = group('', ...roof,
        box(-20, 0, -20, -16, high, 20), box(16, 0, -20, 20, high, 20), box(-20, 0, 16, 20, high, 20),
        box(-20, 0, -20, -gap / 2, high, -16), box(gap / 2, 0, -20, 20, high, -16));
      const { from, solid: boxes } = solidOf(thing, [unit]), all = told(boxes, from);
      return Array.from({ length: 15 }, (_, i) => holds(all, 0, (i + 0.5) * 3.2, 0)).indexOf(false);
    };
    const roof = () => box(-20, 48, -20, 20, 57.6, 20);
    // one with nothing but a window, one with a door; one without a roof they could jump out of, and one they could not
    expect([room(0.05, 8, 48, roof()), room(0.05, 16, 48, roof()), room(0.05, 8, 16), room(0.05, 8, 48)]).toEqual([1, 0, 0, 6]);
    // (a door that is wide enough beside a castle's masonry is none at life size)
    expect(room(0.04375, 16, 48, roof())).toBe(0);
  });

  it('is of a door only its frame when it stands open: the rest is told by itself', () => {
    const door = group('', box(-24, 0, -4, -16, 32, 4), group('leaf -16 0 0', box(-16, 0, 0, 16, 32, 4)));
    const { from, solid: frame, opens } = solidOf(door);
    expect(told(frame, from)).toEqual([[-24, 0, -4, -16, 32, 4]]);
    expect(told(opens!, from)).toEqual([[-16, 0, 0, 16, 32, 4]]);
    expect(told(solidOf(group('', box(0, 0, 0, 8, 32, 8), group('portcullis 0 0 0', box(8, 0, 0, 16, 32, 8)))).opens!, [0, 0])).toHaveLength(1);
    expect(solidOf(box(0, 0, 0, 8, 32, 8))).not.toHaveProperty('opens');
    const castle = solidOf(group('', box(0, 0, 0, 8, 32, 8), group('drawbridge 0 0 0', box(8, 0, 0, 16, 3.2, 8))));
    expect([castle.solid, castle.spans].map((of) => told(of!, [0, 0]).length), 'and a drawbridge is told apart too').toEqual([1, 1]);
  });

  it('is nothing of a flag, of a fire, or of what gives way to whoever comes', () => {
    const flag = box(8, 32, 0, 40, 64, 1);
    flag.name = 'a flag';
    const post = [-4, 0, -4, 4, 32, 4] as const;
    expect(solid(group('', box(...post), flag, box(-40, 0, -4, -20, 32, 4, new FlameMaterial()), group('beam 0 30 0', box(4, 20, -4, 60, 26, 4))))).toEqual([[...post]]);
    expect(solidOf(flag)).toEqual({ from: [0, 0], solid: [] });
  });

  it('is told where the thing stands, turned as it is', () => {
    const lying = box(-4, -4, 0, 4, 4, 32);
    lying.rotation.x = -Math.PI / 2;
    lying.position.set(8, 0, 12);
    expect(solid(group('', lying))).toEqual([[4, 0, 8, 12, 32, 16]]);
  });
});
