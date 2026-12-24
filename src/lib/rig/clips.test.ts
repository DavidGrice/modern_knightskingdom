import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { loadClip, turned, type Turn } from './clips';
import { UNIT } from './figures';
import { BONES, type RigBone } from './joints';

const X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, 1);
const RIGHT = X.clone().negate(); // (a figure looks to +z, its left hand is at +x)
const near = (v: THREE.Vector3, to: THREE.Vector3) => expect(v.distanceTo(to), `${v.toArray().map((n) => n.toFixed(3))}`).toBeLessThan(1e-6);

describe("a turn in the animations' numbers", () => {
  it('a bearing turns the front to the right, a pitch raises it, a roll leans what stands upright to the right', () => {
    near(AHEAD.clone().applyQuaternion(turned([90, 0, 0])), RIGHT);
    near(AHEAD.clone().applyQuaternion(turned([0, 90, 0])), UP);
    near(UP.clone().applyQuaternion(turned([0, 0, 90])), RIGHT);
  });
  it('rolls first, then pitches, and turns to its bearing last', () => {
    const [bearing, pitch, roll] = [turned([40, 0, 0]), turned([0, 25, 0]), turned([0, 0, -70])];
    expect(turned([40, 25, -70]).angleTo(bearing.multiply(pitch).multiply(roll))).toBeLessThan(1e-6);
  });
});

type Frame = { pos: number[]; rot: Turn };
const STAYS: Frame = { pos: [0, 0, 0], rot: [0, 0, 0] };
const REST: Partial<Record<RigBone, Frame>> = { hips: { pos: [10, 6000, -40], rot: [0, 0, 0] }, leftarm: { pos: [0, 0, 0], rot: [10, -45, -15] } };
/** an animation's file; the tracks not given stand as in the rest pose */
const file = (tracks: Partial<Record<string, Frame[]>>, frames = 1) => ({
  num_frames: frames,
  tracks: [...new Set([...BONES, ...Object.keys(tracks)])].map((name) => ({
    name, frames: tracks[name] ?? Array.from({ length: frames }, () => REST[name as RigBone] ?? STAYS),
  })),
});
const files: Record<string, unknown> = { anim_r_restpose: file({}) };
const serve = (more: Record<string, unknown>) => {
  Object.assign(files, more);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const name = url.split('/').pop()!.replace('.json', '');
    return files[name] ? new Response(JSON.stringify(files[name])) : new Response(null, { status: 404 });
  }));
};
afterEach(() => { vi.unstubAllGlobals(); });
const turnOf = ({ turns }: { turns: Float32Array }, frame: number) => new THREE.Quaternion().fromArray(turns, 4 * frame);
/** (they are kept in single precision) */
const same = (turn: THREE.Quaternion, as = new THREE.Quaternion()) => expect(turn.angleTo(as)).toBeLessThan(1e-3);

describe('an animation made ready to play', () => {
  it('has the turns of every bone, and passes over what is none: a horse, a sword', async () => {
    serve({ turns: file({ head: [{ pos: [0, 0, 0], rot: [30, 0, 0] }, { pos: [0, 0, 0], rot: [60, 5, 0] }], horsebody: [STAYS, STAYS], sword: [STAYS, STAYS] }, 2) });
    const { frames, bones } = await loadClip('turns');
    expect([frames, Object.keys(bones).sort()]).toEqual([2, [...BONES].sort()]);
    same(turnOf(bones.head, 1), turned([60, 5, 0]));
    same(turnOf(bones.leftarm, 1), turned([10, -45, -15]));
  });

  it('has how far a bone is off where it stands at rest, in metres of a figure; nothing of one that stays there', async () => {
    const step = 500 / UNIT; // (a metre in its own numbers)
    serve({ moves: file({ hips: [{ pos: [10, 6000, -40], rot: [0, 0, 0] }, { pos: [10 + 0.1 * step, 6000 - 0.4 * step, -40 + 0.2 * step], rot: [0, 0, 0] }] }, 2) });
    const { bones } = await loadClip('moves');
    // (its third axis goes the other way, into the picture)
    const want = [0, 0, 0, 0.1, -0.4, -0.2];
    bones.hips.moves!.forEach((move, i) => expect(move, `${i}`).toBeCloseTo(want[i], 5));
    expect([bones.head.moves, bones.leftarm.moves]).toEqual([null, null]);
  });

  it('has a bowman stand with his side to what he shoots at, and look at it', async () => {
    const looks = (bearing: number): Frame => ({ pos: [0, 0, 0], rot: [bearing, 0, 0] });
    serve({ anim_g_longbowshot: file({ head: [looks(0), looks(80)] }, 2), anim_g_other: file({ head: [looks(0), looks(80)] }, 2) });
    const { bones: { hips, body, head } } = await loadClip('anim_g_longbowshot');
    const facing = (frame: number, ...on: { turns: Float32Array }[]) => (
      on.reduce((turn, bone) => turn.multiply(turnOf(bone, frame)), new THREE.Quaternion())
    );
    same(facing(1, hips, body, head));
    expect(THREE.MathUtils.radToDeg(facing(1, hips, body).angleTo(new THREE.Quaternion()))).toBeCloseTo(80, 3);
    const { bones: other } = await loadClip('anim_g_other');
    same(turnOf(other.hips, 1));
  });

  it('is loaded once for everybody; one that is not there is named, and asked for again by the next', async () => {
    serve({ once: file({}) });
    const [a, b] = await Promise.all([loadClip('once'), loadClip('once')]);
    expect(b).toBe(a);
    const asked = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/missing.json')).length;
    await expect(loadClip('missing')).rejects.toThrow('no animation "missing" (404)');
    await expect(loadClip('missing')).rejects.toThrow('no animation "missing" (404)');
    expect(asked()).toBe(2);
  });
});
