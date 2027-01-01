// Where a guard is posted on a piece: up on its walk, behind its parapet, with a clear shot at whoever comes.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { assembleRiggedMinifig } from '@/lib/minifigRig';
import { meshesOf } from '@/lib/meshesOf';
import { loadMould, type Mould } from '@/lib/rig/moulds';
import { AT_THE_READY, BURDENS } from '@/lib/rig/stances';
import { hasFile } from '@/testing/assets';
import { figureTurn } from '../facing';
import { firstMet, levelRound, roomFor, solidAt, topUnder } from '../solidGeometry';
import { BUILDABLES } from './buildables';
import { KEEP_PART_BY_ID } from './keep';
import { originalLook } from './minifigs';
import { postOf, postOn, postsOf, type Spot } from './posts';
import { shapeOf } from './shapes';

/** what has a walk to be manned */
const WALLS = ['stonewall', 'mc006', 'mc008', 'mc009', 'mc010', 'c2_wall'];
const TOWERS = ['tower', 'mc003', 'mc004', 'gatehouse'];
const SPOTS: Spot[] = ['gap', 'bow', 'blade'];
const manned = Object.values(KEEP_PART_BY_ID).filter((part) => part.manned).map(({ piece }) => piece);
/** how high over their feet somebody aims, and is aimed at; and how low a crossbow is that he levels */
const CHEST = 1.2, CROSSBOW = 1;

const solidsOf = (type: string) => [solidAt(shapeOf(type), { x: 0, z: 0 })];

describe('the post of a piece', () => {
  it('there are two on a tower, and three on a long wall', () => {
    expect(Object.fromEntries([...WALLS, ...TOWERS].map((type) => [type, postsOf(type).length]))).toEqual({
      stonewall: 3, mc006: 3, mc008: 3, mc009: 3, mc010: 1, c2_wall: 3, tower: 2, mc003: 2, mc004: 2, gatehouse: 1,
    });
  });

  it('is where it was measured to be', () => {
    const tenth = (n: number) => (Math.round(n * 10) / 10 + 0).toFixed(1);
    const posts = Object.fromEntries([...WALLS, ...TOWERS].map((type) => {
      const post = postOf(type)!;
      return [type, [`${post.y.toFixed(2)} up`, ...SPOTS.map((spot) => `${spot} ${tenth(post[spot].x)} ${tenth(post[spot].z)}`)].join(', ')];
    }));
    expect(posts).toMatchInlineSnapshot(`
      {
        "c2_wall": "3.84 up, gap 0.0 -0.5, bow -0.3 -0.6, blade -0.3 0.3",
        "gatehouse": "5.60 up, gap -2.7 -0.1, bow -2.7 -0.2, blade -2.7 0.5",
        "mc003": "2.88 up, gap 0.9 -1.3, bow 0.5 -1.4, blade 0.5 -0.7",
        "mc004": "2.88 up, gap 0.9 -1.3, bow 0.5 -1.4, blade 0.5 -0.5",
        "mc006": "3.84 up, gap 0.0 -0.5, bow -0.3 -0.6, blade -0.3 0.3",
        "mc008": "3.84 up, gap 0.0 -0.5, bow -0.3 -0.6, blade -0.3 0.3",
        "mc009": "3.84 up, gap 0.0 -0.5, bow -0.3 -0.6, blade -0.3 0.3",
        "mc010": "3.84 up, gap 3.2 -0.5, bow 2.9 -0.6, blade 2.9 0.1",
        "stonewall": "3.84 up, gap 0.0 -0.3, bow -0.3 -0.4, blade -0.3 0.5",
        "tower": "2.88 up, gap 0.9 -1.3, bow 0.5 -1.4, blade 0.5 -0.7",
      }
    `);
  });

  it('has room for them wherever they stand, is level under their feet, and has a parapet before them that they shoot over', () => {
    // (only where somebody can be posted there is ever a second one)
    const several = [...new Set([...WALLS, ...TOWERS, ...manned])];
    const all = BUILDABLES.map(({ id }) => ({ type: id, posts: postsOf(id).slice(0, several.includes(id) ? Infinity : 1) }));
    for (const { type, posts } of [...all, ...([-1, 1] as const).map((side) => ({ type: 'lion_gate', posts: postsOf('lion_gate', side) }))]) {
      const solids = solidsOf(type), y = posts[0]?.y;
      // (each has a place of his own, and there is nothing in between)
      posts.forEach(({ blade }, i) => posts.slice(0, i).forEach((other) => {
        expect(Math.hypot(blade.x - other.blade.x, blade.z - other.blade.z), type).toBeGreaterThan(0.95);
        const [first] = posts, on = (t: number) => [first.blade.x + (blade.x - first.blade.x) * t, first.blade.z + (blade.z - first.blade.z) * t];
        for (let t = 0; t <= 1; t += 0.05) expect(levelRound(solids, on(t)[0], on(t)[1], y, 0.25), type).toBe(true);
      }));
      for (const post of posts) for (const spot of SPOTS) {
        const { x, z } = post[spot], r = spot === 'bow' ? 0.19 : 0.3;
        expect([type, spot, levelRound(solids, x, z, y, r), roomFor(solids, [], x, z, { r, low: y + 0.5, high: y + 1.8 })]).toEqual([type, spot, true, true]);
      }
      for (const { x, z } of posts.flatMap(({ gap, bow }) => [gap, bow])) {
        const before = Array.from({ length: 11 }, (_, i) => topUnder(solids, x, z - 0.3 - i / 10, 0, y + 1.8) - y); // (but no roof over their heads)
        expect(Math.max(...before), type).toBeGreaterThanOrEqual(0.5);
        expect(Math.max(...before), type).toBeLessThanOrEqual(CHEST);
      }
    }
  });

  it('has the crossbow in the gap, and the middle of the gap for whoever comes over it', () => {
    for (const type of [...WALLS, ...TOWERS]) {
      const { y, gap, bow } = postOf(type)!, solids = solidsOf(type);
      const stone = (x: number, z: number) => Math.max(...Array.from({ length: 11 }, (_, i) => topUnder(solids, x, z - 0.3 - i / 10, 0, Infinity))) - y;
      for (const right of [0, 0.2, 0.4, 0.6]) expect(stone(bow.x + right, bow.z), `${type}, ${right} m to his right`).toBeLessThan(CROSSBOW);
      // (a gap is as wide as two studs)
      for (const side of [-0.3, 0, 0.3]) expect(stone(gap.x + side, gap.z), `${type}, ${side} m beside the middle`).toBeLessThan(CROSSBOW);
    }
  });

  it('looks out from a wall or a tower at whoever stands 8 m before it, and at nobody close under it', () => {
    for (const type of [...WALLS, ...TOWERS]) {
      const { y, bow: { x, z } } = postOf(type)!, solids = solidsOf(type);
      const sees = (far: number) => firstMet(solids, x, y + CHEST, z, 0, -y, -far, { near: 1.3, under: y + 1.6, feet: y }) > 1;
      expect([sees(8), sees(1.2)], type).toEqual([true, false]);
    }
  });

  it('is there for all of a castle that is to be manned, and not for what has no parapet', () => {
    expect(manned.map((type) => postOf(type))).not.toContain(null);
    expect(['mc005', 'mc001', 'gate', 'barrel', 'palisade'].map((type) => postOf(type))).toEqual([null, null, null, null, null]);
  });

  it('goes with the piece wherever that stands, however it is turned and however large', () => {
    const { y, bow } = postOf('stonewall')!;
    // a quarter to the left: what was ahead (-z) is to the west (-x), and what was to the right (+x) ahead of that, north (-z)
    const { yaw, ...at } = postOn('stonewall', { x: 100, y: 5, z: 200, turn: Math.PI / 2, scale: 2 }, 'bow')!;
    expect(yaw).toBe(Math.PI / 2);
    expect([at.x, at.y, at.z].map((n) => +n.toFixed(6))).toEqual([100 + 2 * bow.z, 5 + 2 * y, 200 - 2 * bow.x].map((n) => +n.toFixed(6)));
    expect(postOn('mc005', { x: 0, y: 0, z: 0, turn: 0, scale: 1 }, 'gap')).toBeNull();
  });
});

describe.skipIf(!hasFile('/assets/minifigs/minifigkingleo01.obj'))('what a guard holds at his post (this machine only)', () => {
  /** the figure's things, as its hands have them there, that are in the stone of the piece it is posted on */
  const inTheStone = async (type: string, spot: Spot, has: Mould[], shield = false) => {
    const { y, [spot]: { x, z } } = postOf(type)!, rig = await assembleRiggedMinifig(originalLook('Guard', 'minifiggenericgood00'));
    for (const mould of has) rig.grips.right.add((await loadMould({ mould })).clone());
    if (shield) {
      rig.grips.left.add((await loadMould({ mould: 'lionshield' })).clone());
      rig.animator.carry(BURDENS.lion);
    }
    rig.animator.stand(spot === 'bow' ? AT_THE_READY : null);
    rig.animator.update(0);
    rig.group.position.set(x, y, z);
    rig.group.rotation.y = figureTurn(0);
    rig.group.updateMatrixWorld(true);
    const { blocks } = shapeOf(type), a = new THREE.Vector3(), b = new THREE.Vector3(), at = new THREE.Vector3();
    let within = 0;
    for (const grip of [rig.grips.right, rig.grips.left]) {
      for (const mesh of meshesOf(grip)) {
        const corners = mesh.geometry.getAttribute('position');
        for (let i = 0; i < corners.count; i++) {
          // (along every edge of what is drawn: a blade has corners at its ends only)
          a.fromBufferAttribute(corners, i).applyMatrix4(mesh.matrixWorld);
          b.fromBufferAttribute(corners, i % 3 === 2 ? i - 2 : i + 1).applyMatrix4(mesh.matrixWorld);
          for (let t = 0; t <= 1; t += 0.05) {
            at.lerpVectors(a, b, t);
            if (blocks.some(([x0, y0, z0, x1, y1, z1]) => x0 < at.x && at.x < x1 && y0 < at.y && at.y < y1 && z0 < at.z && at.z < z1)) within++;
          }
        }
      }
    }
    return within;
  };

  it('is clear of the battlements: a crossbow over the gap, a blade and a shield behind it', async () => {
    const stuck: Record<string, number> = {};
    for (const type of ['tower', ...manned]) {
      stuck[`${type}, crossbow`] = await inTheStone(type, 'bow', ['crossbow', 'bolt']);
      stuck[`${type}, sword and shield`] = await inTheStone(type, 'blade', ['sword'], true);
      stuck[`${type}, halberd`] = await inTheStone(type, 'blade', ['halberd']);
    }
    expect(Object.entries(stuck).filter(([, times]) => times)).toEqual([]);
    // (which they are not, with no spot of their own)
    expect(await inTheStone('stonewall', 'gap', ['crossbow', 'bolt'])).toBeGreaterThan(100);
    expect(await inTheStone('stonewall', 'gap', ['sword'], true)).toBeGreaterThan(100);
  });
});
