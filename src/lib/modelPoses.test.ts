import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { hasFile, loadGlb } from '@/testing/assets';
import { meshesOf } from './meshesOf';
import { putGlbRight, putObjRight } from './modelPoses';
import poses from './modelPoses.generated.json';
import { loadObjMtl } from './obj/load';

// (an engine stays in one piece here: the triangles of its turns are numbered as in its file)
vi.mock('./movingParts', async (original) => ({ ...(await original<object>()), takeApart: () => {} }));

// two models of the original's that there are not: a bar with a hook, which is a part of its own, and somebody in the air
vi.mock('./modelPoses.generated.json', async (original) => {
  const { default: real } = await original<{ default: typeof poses }>();
  const half = Math.SQRT1_2;
  return {
    default: {
      ...real,
      zz_hook: {
        was: [4, -8, 0],
        turns: [
          { about: [0, -8, 0], turn: [0, 0, half, half], parts: [12], runs: [[1, 1, 1]] }, // a quarter turn about z
          { about: [0, 0, 0], turn: [1, 0, 0, 0], parts: [7, 12], runs: [[0, 2, 1], [1, 1, 1]] }, // and with the bar half a turn about x
        ],
      },
      zz_aloft: { was: [4, -8, 0], turns: [{ about: [4, -8, 0], turn: [1, 0, 0, 0], shift: [-1, 6, 10], runs: [[0, 0, 1]] }] },
    },
  };
});

type Point = [x: number, y: number, z: number];
/** a mesh of these corners, three to a triangle, all looking to the right */
function mesh(name: string, ...corners: Point[]): THREE.Mesh {
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3))
    .setAttribute('normal', new THREE.Float32BufferAttribute(corners.flatMap(() => [1, 0, 0]), 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const made = new THREE.Mesh(geometry);
  made.name = name;
  return made;
}
const rows = ({ geometry }: THREE.Mesh, what: 'position' | 'normal'): number[][] => {
  const { array } = geometry.getAttribute(what);
  return Array.from({ length: array.length / 3 }, (_, i) => [...array.slice(3 * i, 3 * i + 3)].map((n) => Math.round(n * 1000) / 1000 + 0));
};

const HOOK: Point[] = [[4, -8, 0], [6, -8, 0], [4, -8, 2]], BAR: Point[] = [[0, 0, 0], [0, -8, 0], [0, -8, 1]];
const OTHER: Point[] = [[20, 0, 0], [21, 0, 0], [20, 0, 1]];
/** the hook turned about its own end, upright on the bar, and then with the bar about the foot of that */
const HOOK_RIGHT = [[0, 4, 0], [0, 2, 0], [0, 4, -2]], BAR_RIGHT = [[0, 0, 0], [0, 8, 0], [0, 8, -1]];

describe('a model that lies wrong in our file of it', () => {
  it('is put right in the .glb file, where a part is some of the triangles of each material', async () => {
    const grey = mesh('', ...OTHER, ...OTHER, ...BAR), brown = mesh('', ...OTHER, ...HOOK, ...OTHER);
    await putGlbRight('zz_hook', [grey, brown]);
    expect(rows(grey, 'position')).toEqual([...OTHER, ...OTHER, ...BAR_RIGHT]);
    expect(rows(brown, 'position')).toEqual([...OTHER, ...HOOK_RIGHT, ...OTHER]);
    // what looked right looks up its bar now, and with the bar down (heights grow downwards)
    expect(rows(brown, 'normal').slice(2, 4)).toEqual([[1, 0, 0], [0, -1, 0]]);
    expect(rows(grey, 'normal').at(-1)).toEqual([1, 0, 0]);
  });

  it('and in the OBJ file, where it is a mesh whose name begins with its number', async () => {
    const parts = [mesh('012_L_4_Hook', ...HOOK), mesh('007_L_3_Bar', ...BAR), mesh('112_shape', ...OTHER)];
    await putObjRight('zz_hook', parts);
    expect(parts.map((part) => rows(part, 'position'))).toEqual([HOOK_RIGHT, BAR_RIGHT, OTHER]);
  });

  it('is shifted after its turn, where it has to be', async () => {
    const aloft = mesh('', ...HOOK, ...OTHER);
    await putGlbRight('zz_aloft', [aloft]);
    expect(rows(aloft, 'position')).toEqual([[3, -2, 10], [5, -2, 10], [3, -2, 8], ...OTHER]);
    expect(rows(aloft, 'normal')[0]).toEqual([1, 0, 0]);
  });

  it('has its size measured anew by whoever asks', async () => {
    const parts = [mesh('012_hook', ...HOOK), mesh('007_bar', ...BAR)];
    await putObjRight('zz_hook', parts);
    for (const { geometry } of parts) expect(geometry.boundingSphere).toBeNull();
    const { min, max } = new THREE.Box3().setFromObject(new THREE.Group().add(...parts));
    expect([min, max].map((p) => p.toArray().map((n) => Math.round(n) + 0))).toEqual([[0, 0, -2], [0, 8, 0]]);
  });

  it('is left as it is in a file that has it otherwise: one from a converter that knows better', async () => {
    const parts = [mesh('012_hook', [4, -8, 0.5], [6, -8, 0], [4, -8, 2]), mesh('007_bar', ...BAR)], were = parts.map((part) => rows(part, 'position'));
    await putObjRight('zz_hook', parts);
    await putGlbRight('zz_hook', [parts[1], parts[0]]);
    expect(parts.map((part) => rows(part, 'position'))).toEqual(were);
  });

  it('is known by its name, and every other one is left alone', async () => {
    const parts = [mesh('012_hook', ...HOOK), mesh('007_bar', ...BAR)];
    for (const name of ['zz_hoo', 'oc6098-2', '']) await putObjRight(name, parts);
    expect(parts.map((part) => rows(part, 'position'))).toEqual([HOOK, BAR]);
  });

  it("is known by the original's name for it, where ours is another: our cannon is its c3_cannon", async () => {
    const { was, turns } = poses.c3_cannon, runs = turns.flatMap((turn) => turn.runs);
    /** as many corners to each mesh as the table names, and all where the first of them is in our file */
    const made = () => Array.from({ length: 1 + Math.max(...runs.map(([of]) => of)) }, (_, i) =>
      mesh('', ...Array.from({ length: 3 * Math.max(1, ...runs.filter(([of]) => of === i).map(([, first, count]) => first + count)) }, () => was as Point)));
    const [as, ours, theirs] = [made(), made(), made()];
    await putGlbRight('cannon', ours);
    await putGlbRight('c3_cannon', theirs);
    const [asMade, oursNow, theirsNow] = [as, ours, theirs].map((meshes) => meshes.map((one) => rows(one, 'position')));
    expect(oursNow).toEqual(theirsNow);
    expect(oursNow).not.toEqual(asMade);
  });
});

describe('the table', () => {
  interface Turn { about: number[]; turn: number[]; shift?: number[]; parts?: number[]; runs?: number[][] }
  const table = Object.entries(poses as Record<string, { was: number[]; turns: Turn[] }>).filter(([name]) => !name.startsWith('zz_'));
  it('turns every part by a turn, and says for each where it is in either file', () => {
    expect(table.length).toBeGreaterThan(70);
    for (const [name, { was, turns }] of table) {
      expect(was, name).toHaveLength(3);
      for (const { about, turn, shift, parts, runs } of turns) {
        expect(about, name).toHaveLength(3);
        expect(Math.hypot(...turn), name).toBeCloseTo(1, 5);
        if (shift) expect(shift, name).toHaveLength(3);
        // a map has no .obj file, and a minifigure no .glb file
        expect([name, !!parts?.length, !!runs?.length]).toEqual([name, !/^(template|challenge)-/.test(name), !name.startsWith('minifig')]);
      }
    }
  });
  it('names no run twice in one turn', () => {
    for (const [name, { turns }] of table) {
      for (const { runs = [] } of turns) {
        const ends = new Map<number, number>(); // of each mesh, the triangle after the last one named
        for (const [mesh, first, count] of runs) {
          expect([name, first >= (ends.get(mesh) ?? 0), count > 0]).toEqual([name, true, true]);
          ends.set(mesh, first + count);
        }
      }
    }
  });
});

// ---- the files themselves ----

const RIGS = '/assets/props/objrig/', CASTLE = '/assets/props/buildings/';
/** the corners of `meshes`, standing as in the game: x, the height, and the way a placed piece looks */
const corners = (meshes: THREE.Mesh[]): THREE.Vector3[] => meshes.flatMap(({ geometry }) => {
  const at = geometry.getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => new THREE.Vector3(at.getX(i), -at.getY(i), -at.getZ(i)));
});
const place = (p: THREE.Vector3): string => p.toArray().map((n) => (Math.round(n * 100) / 100 + 0).toFixed(2)).join();

describe('in the game (this machine only)', () => {
  const both = Object.keys(poses).filter((name) => hasFile(`${RIGS}${name}.obj`) && hasFile(`${CASTLE}${name}.glb`));
  it.skipIf(!both.length)('every piece is the same in both its files', async () => {
    for (const name of both) {
      const [obj, glb] = [await loadObjMtl(RIGS, name), await loadGlb(`${CASTLE}${name}.glb`)].map((model) => new Set(corners(meshesOf(model)).map(place)));
      expect([name, [...glb].filter((p) => !obj.has(p)).length]).toEqual([name, 0]);
    }
  });

  it.skipIf(!hasFile(`${RIGS}oc6096-5.obj`))('the ladder of the siege stair hangs by its two hooks from the bar at the top, and ends over the plate it stands on', async () => {
    const boxes = new Map(meshesOf(await loadObjMtl(RIGS, 'oc6096-5')).map((mesh) => [mesh.name, new THREE.Box3().setFromPoints(corners([mesh]))]));
    const { min, max } = boxes.get('035_OC_6096-5_PART_5')!, bar = boxes.get('028_OC_6096-5_PART_6_Pivot')!, plate = boxes.get('004_OC_6096-5_PART_1')!;
    expect(max.y).toBeGreaterThan(bar.min.y);
    expect(max.y).toBeLessThan(bar.max.y);
    expect([min.y, max.y - min.y].map(Math.round)).toEqual([2, 59]);
    expect(plate.max.y).toBeCloseTo(3.2, 1);
  });

  it.each(['challenge-2', 'challenge-6'] as const)('Richard and Cedric stand on the ground of %s, and do not hang over it', async (name) => {
    const file = `/assets/worlds/${name}.glb`;
    if (!hasFile(file)) return;
    const meshes = meshesOf(await loadGlb(file)), shifted = poses[name].turns.filter((turn) => 'shift' in turn);
    expect(shifted.length).toBeGreaterThan(0);
    for (const { runs } of shifted) {
      const heights = runs.flatMap(([mesh, first, count]) => corners([meshes[mesh]]).slice(3 * first, 3 * (first + count)).map(({ y }) => y));
      expect(Math.min(...heights)).toBeCloseTo(0, 2);
      expect(Math.max(...heights)).toBeGreaterThan(40);
    }
  });

  // the small lion flags of King Leo's castle: a board with two clips, to hang from a bar that sticks out of the wall
  it.each([['oc6098-3', 66], ['oc6098-4', 18], ['oc6098b1', 140], ['oc6098b3', 82]] as const)('the lion of %s hangs upright, with its clips round the bar', async (name, part) => {
    const file = `${CASTLE}${name}.glb`;
    if (!hasFile(file)) return;
    const meshes = meshesOf(await loadGlb(file)), { runs } = poses[name].turns.find(({ parts }) => (parts as number[])[0] === part)!;
    const flag = runs.flatMap(([mesh, first, count]) => {
      const uv = meshes[mesh].geometry.getAttribute('uv');
      return corners([meshes[mesh]]).slice(3 * first, 3 * (first + count)).map((at, i) => ({ at, v: uv?.getY(3 * first + i) ?? null }));
    });
    // the upper edge of the lion's picture is at the upper edge of the board
    const lion = flag.filter(({ v }) => v !== null);
    const [lower, upper] = [Math.min(...lion.map(({ at }) => at.y)), Math.max(...lion.map(({ at }) => at.y))];
    expect(upper - lower).toBeCloseTo(15, 1);
    expect(lion.filter(({ at, v }) => Math.abs(at.y - (v === 0 ? upper : lower)) > 0.1)).toEqual([]);
    // what else is there is the bar and the two arms that hold it: the clips are at their thickest at the height of that
    const box = new THREE.Box3().setFromPoints(flag.map(({ at }) => at)), theirs = new Set(flag.map(({ at }) => place(at)));
    const bar = new THREE.Box3().setFromPoints(corners(meshes).filter((at) => box.containsPoint(at) && !theirs.has(place(at))));
    const thickest = flag.filter(({ at }) => at.z - box.min.z < 0.05 || box.max.z - at.z < 0.05);
    expect(thickest.length).toBeGreaterThan(0);
    for (const { at } of thickest) expect(at.y).toBeCloseTo((bar.min.y + bar.max.y) / 2, 0);
  });
});
