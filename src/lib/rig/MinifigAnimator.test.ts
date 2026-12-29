import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { bareRig, still } from '@/testing/figure';
import { CLIP_FPS, turned, type Turn } from './clips';
import { UNIT } from '../scale';
import { BONES } from './joints';
import { MinifigAnimator } from './MinifigAnimator';
import { BURDENS, HANDS_UP, SEATED } from './stances';

type Frame = { pos?: number[]; rot?: Turn };
/** an animation's file: what is named moves as it says, frame by frame, and the other bones stay as they stand */
const file = (frames: number, tracks: Partial<Record<string, (i: number) => Frame>> = {}) => ({
  num_frames: frames,
  tracks: [...new Set([...BONES, ...Object.keys(tracks)])].map((name) => ({
    name, frames: Array.from({ length: frames }, (_, i) => ({ pos: [0, 0, 0], rot: [0, 0, 0], ...tracks[name]?.(i) })),
  })),
});
/** the files there are; every animation is loaded once, so each test has names of its own */
const files: Record<string, ReturnType<typeof file>> = { anim_r_restpose: file(1) };
const nameOf = (url: string) => url.split('/').pop()!.replace('.json', '');
const serve = (more: typeof files = {}) => {
  Object.assign(files, more);
  vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(files[nameOf(url)])));
};
/** metres, in an animation's own numbers */
const metres = (m: number) => (m * 500) / UNIT;

/** the loads held until the test lets each one come back */
const held = new Map<string, () => void>();
function hold(...names: string[]) {
  vi.stubGlobal('fetch', (url: string) => new Promise((resolve) => {
    const name = nameOf(url), back = () => resolve(new Response(JSON.stringify(files[name] ?? file(1))));
    if (names.includes(name)) held.set(name, back);
    else back();
  }));
}
const settle = async () => { for (let k = 0; k < 20; k++) await Promise.resolve(); await new Promise((r) => { setTimeout(r); }); };
const comeBack = async (name: string) => { held.get(name)!(); await settle(); };
afterEach(() => { vi.unstubAllGlobals(); held.clear(); });

const STRAIGHT = new THREE.Quaternion();
/** how far a joint is turned from there (radians) */
const off = (joint: THREE.Object3D, there: THREE.Quaternion) => joint.quaternion.angleTo(there);

describe("a figure's animator", () => {
  it('plays the clip asked for last, whichever load comes back first', async () => {
    hold('race_first', 'race_second');
    const { animator: a } = bareRig();
    const first = a.play('race_first'), second = a.play('race_second');
    await comeBack('race_second');
    await second;
    expect(a.current).toBe('race_second');
    // the first's load comes back last: it is not taken up over the later one
    await comeBack('race_first');
    await first;
    expect(a.current).toBe('race_second');
  });

  it('keeps the clip it plays when that clip is asked for again while another load is out', async () => {
    hold('again_run');
    const { animator: a } = bareRig();
    await a.play('again_rest');
    const run = a.play('again_run');
    await a.play('again_rest');
    await comeBack('again_run');
    await run;
    expect(a.current).toBe('again_rest');
  });

  it('takes over a new pace of the clip it plays, and plays on from where it was', async () => {
    serve({ pace: file(40, { rightarm: (i) => ({ rot: [0, i, 0] }) }) });
    const { animator: a, joints } = bareRig();
    await a.play('pace');
    a.update(0.2);
    a.update(0.2); // past the cross-fade: frame 6
    await a.play('pace', { timeScale: 2 });
    a.update(0.2);
    expect(-joints.rightarm.rotation.x * THREE.MathUtils.RAD2DEG).toBeCloseTo(12, 4);
  });

  it('lets go of a figure that falls apart: who asked for it moves its limbs, and no clip does', async () => {
    serve({ let_go: file(4, { head: () => ({ rot: [0, 30, 0] }) }) });
    const { animator: a, joints } = bareRig();
    await a.play('let_go');
    a.release();
    joints.head.position.set(3, 1, 2);
    for (let k = 0; k < 20; k++) a.update(0.05);
    expect(joints.head.position.toArray()).toEqual([3, 1, 2]);
    expect(off(joints.head, STRAIGHT)).toBe(0);
  });

  it('turns a limb the short way between two frames, however differently the original writes them', async () => {
    // the same turn twice, in quite other numbers: an arm that stays where it is (half way between the numbers it points up)
    const written: Turn[] = [[10, -45, -15], [190, -135, 165]];
    serve({ twice: file(2, { leftarm: (i) => ({ rot: written[i] }) }) });
    const { animator: a, joints } = bareRig();
    await a.play('twice');
    a.update(2 * 2 / CLIP_FPS); // (past the cross-fade, on its first frame)
    const first = joints.leftarm.quaternion.clone();
    for (let k = 0; k < 8; k++) {
      a.update(0.25 / CLIP_FPS);
      expect(joints.leftarm.quaternion.angleTo(first), `${k}`).toBeLessThan(1e-3);
    }
  });

  it('goes on in the step of another one, whatever it was in the middle of: the same person in other colours', async () => {
    serve({
      step: file(9, { rightarm: (i) => ({ rot: [0, 5 * i, 0] }), hips: (i) => ({ pos: [0, metres(.01 * i), 0] }) }),
      stride: file(12, { leftarm: (i) => ({ rot: [3 * i, 0, 0] }), hips: (i) => ({ pos: [0, metres(-.02 * i), 0] }) }),
    });
    const before = bareRig(), after = bareRig(), ended = vi.fn(), a = before.animator;
    after.joints.hips.position.y += .1; // (a figure whose legs are longer)
    const b = new MinifigAnimator(after.joints, still());
    await a.play('step');
    a.update(.3);
    a.stand(HANDS_UP);
    a.carry(BURDENS.bow);
    a.glance = .3;
    await a.play('stride', { loop: false, timeScale: 1.5, cue: 4, onEnd: ended });
    a.update(.07); // (the one animation is still fading into the other)
    b.takeOver(a);
    const same = (what: string) => {
      for (const bone of BONES) {
        const { position: { x, y, z }, quaternion } = before.joints[bone], other = after.joints[bone];
        expect(other.quaternion.toArray(), `${what}: ${bone}`).toEqual(quaternion.toArray().map((q) => expect.closeTo(q, 9)));
        expect(other.position.toArray(), `${what}: ${bone}`).toEqual([x, expect.closeTo(bone === 'hips' ? y + .1 : y, 9), z]);
      }
    };
    same('at once');
    for (let k = 1; k < 20; k++) {
      a.update(.05);
      b.update(.05);
      same(`${k}`);
    }
    expect(ended).toHaveBeenCalledTimes(2); // (once by each)
    // asked for what it plays already, on the cue it was swung on, it does not swing again
    await b.play('stride', { loop: false, timeScale: 1.5, cue: 4 });
    b.update(0);
    same('and still');
  });

  it('turns the head aside on top of what it plays, and takes no glance along into the next clip', async () => {
    serve({ nod: file(40, { head: () => ({ rot: [0, 20, 0] }) }), gaze: file(40) });
    const { animator: a, joints } = bareRig();
    const ahead = () => new THREE.Vector3(0, 0, 1).applyQuaternion(joints.head.quaternion);
    await a.play('nod');
    a.update(1);
    const nod = joints.head.quaternion.clone();
    expect(ahead().x).toBeCloseTo(0, 6);
    a.glance = 0.5;
    for (let k = 0; k < 3; k++) { // (the same from frame to frame: it does not add up)
      a.update(1 / 30);
      expect(off(joints.head, nod), `${k}`).toBeCloseTo(0.5, 3);
    }
    expect(ahead().x, 'to their left').toBeGreaterThan(0.4);
    expect(off(joints.body, STRAIGHT)).toBe(0);

    // the next clip comes in over what was played, whether they still look aside or not
    await a.play('gaze');
    a.glance = 0;
    a.update(0);
    expect(off(joints.head, nod)).toBeLessThan(1e-3);
    a.update(1);
    expect(off(joints.head, STRAIGHT)).toBeLessThan(1e-3);
  });
});

// G-10 · a swing swung again: the same clip, played again on a new cue, from the frame it is asked from
describe("a figure's animator and a swing's cue", () => {
  it('starts a clip from `from`, and plays it again from there on a new cue — the same cue changes nothing', async () => {
    // (its right arm's pitch is the number of the frame: the joint says which frame is posed)
    serve({ cue_ramp: file(40, { rightarm: (i) => ({ rot: [0, i, 0] }) }) });
    const { animator: a, joints } = bareRig();
    const frame = () => Math.round(-joints.rightarm.rotation.x * THREE.MathUtils.RAD2DEG);
    await a.play('cue_ramp', { loop: false, from: 10, cue: 1 });
    a.update(0.2); // past the cross-fade: 0.2 s on, 3 frames
    expect(frame()).toBe(13);
    await a.play('cue_ramp', { loop: false, from: 10, cue: 1 });
    a.update(0.2);
    expect(frame()).toBe(16);
    await a.play('cue_ramp', { loop: false, from: 10, cue: 2 });
    a.update(0.2);
    expect(frame()).toBe(13);
  });

  it('says once that a clip that is not looped has ended, and stays on its last frame', async () => {
    serve({ ends: file(4, { head: (i) => ({ rot: [0, 10 * i, 0] }) }) });
    const { animator: a, joints } = bareRig();
    const ended = vi.fn();
    await a.play('ends', { loop: false, onEnd: ended });
    a.update(0.19);
    expect(ended).not.toHaveBeenCalled();
    a.update(0.05);
    a.update(1);
    expect(ended).toHaveBeenCalledTimes(1);
    expect(joints.head.rotation.x * THREE.MathUtils.RAD2DEG).toBeCloseTo(-30);
  });
});

// G-11 · how high a clip has the hips: as much over or under where they are as the figure stands, and cross-faded from where
// they were. (A fall ends lying, and the stand from it starts lying.)
describe("a figure's animator and the height of the hips", () => {
  /** a clip that has the hips so far (metres) over where they are in the rest pose, frame by frame */
  const hipsClip = (offs: number[]) => file(offs.length, { hips: (i) => ({ pos: [0, metres(offs[i]), 0] }) });
  const figure = (more: typeof files) => {
    serve(more);
    const { animator: a, joints } = bareRig(), standing = joints.hips.position.y;
    return { a, over: () => joints.hips.position.y - standing };
  };
  it('plays the stand from a fall lying on the ground at its start', async () => {
    const { a, over } = figure({ down_stand: hipsClip([-0.4, -0.4, -0.4, -0.4, -0.4, -0.4, -0.2, 0]) });
    await a.play('down_stand', { loop: false });
    a.update(0.2); // past the cross-fade, on its frame 3 (measured from its frame 0 it was 0, a standing man's)
    expect(over()).toBeCloseTo(-0.4, 6);
    a.update(1); // up, held on its last frame
    expect(over()).toBeCloseTo(0, 6);
  });
  it('fades the hips from the height they were at: the fall ends lying, and the stand takes up from there', async () => {
    const { a, over } = figure({ down_fall: hipsClip([0, -0.2, -0.4, -0.4]), down_up: hipsClip([-0.4, -0.4, -0.4, 0]) });
    await a.play('down_fall', { loop: false });
    a.update(1); // to its last frame, held
    expect(over()).toBeCloseTo(-0.4, 6);
    await a.play('down_up', { loop: false });
    a.update(0.01); // the cross-fade barely begun (faded from the rest height, the hips stood 0.38 higher)
    expect(over()).toBeCloseTo(-0.4, 6);
  });
  it('sinks into a clip that has the hips lower over the fade, not at one blow', async () => {
    const { a, over } = figure({ down_not: hipsClip([0, 0]), down_low: hipsClip([-0.4, -0.4, -0.4, -0.4]) });
    await a.play('down_not');
    await a.play('down_low');
    a.update(0.09); // half way through the cross-fade
    expect(over()).toBeCloseTo(-0.2, 6);
    a.update(0.09);
    expect(over()).toBeCloseTo(-0.4, 6);
  });
  it('is there at once with the first it plays: who lies on the ground from the start does not fall over first', async () => {
    const { a, over } = figure({ down_there: hipsClip([-0.4, -0.4]) });
    await a.play('down_there');
    a.update(0);
    expect(over()).toBeCloseTo(-0.4, 6);
  });
  it('leaps as high as its clip does, and comes down again', async () => {
    const { a, over } = figure({ down_jump: hipsClip([0, 0.25, 0.25, 0.25, 0.25, 0]) });
    await a.play('down_jump', { loop: false });
    a.update(0.2); // frame 3, past the fade
    expect(over()).toBeCloseTo(0.25, 6);
    a.update(1);
    expect(over()).toBeCloseTo(0, 6);
  });
  it('goes up and down in a run as far as the clip does', async () => {
    const strides = [0.02, 0.17, 0.1, 0.02];
    const { a, over } = figure({ down_run: hipsClip(strides) });
    await a.play('down_run');
    a.update(4 / CLIP_FPS); // once round, past the fade: frame 0 again
    const seen = [over()];
    for (let k = 0; k < 4; k++) { a.update(1 / CLIP_FPS); seen.push(over()); }
    for (const [k, up] of [...strides, strides[0]].entries()) expect(seen[k], `frame ${k}`).toBeCloseTo(up, 5);
  });
});

describe('limbs that go their own way whatever is played', () => {
  /** a clip in which every limb leans ahead by 20 degrees, and it has played for a while */
  const leaning = async (name: string) => {
    serve({ [name]: file(3, Object.fromEntries(BONES.map((bone) => [bone, () => ({ rot: [0, -20, 0] as Turn })]))) });
    const rig = bareRig();
    await rig.animator.play(name);
    rig.animator.update(0.4);
    return rig;
  };
  const AS_PLAYED = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(20));

  it("a rider's legs hang straight down; off the horse they walk again", async () => {
    const { animator: a, joints } = await leaning('own_ride');
    a.stand(SEATED);
    a.update(0.02);
    for (const bone of ['leftleg', 'rightleg', 'leftfoot', 'rightfoot'] as const) expect(off(joints[bone], STRAIGHT), bone).toBe(0);
    expect(off(joints.leftarm, AS_PLAYED)).toBeLessThan(1e-3);
    a.stand(null);
    a.update(0.02);
    expect(off(joints.leftleg, AS_PLAYED)).toBeLessThan(1e-3);
  });

  it("a prisoner's hands are up before him, at the height of his head", async () => {
    const { animator: a, group, grips, joints } = await leaning('own_prisoner');
    a.stand(HANDS_UP);
    a.update(0.02);
    group.updateMatrixWorld(true);
    const head = joints.head.getWorldPosition(new THREE.Vector3());
    for (const grip of [grips.left, grips.right]) {
      const at = grip.getWorldPosition(new THREE.Vector3());
      expect(at.y).toBeGreaterThan(head.y);
      expect(at.z).toBeGreaterThan(head.z);
    }
  });

  /** how what goes through the ring of the left hand is turned, in the frame of the body */
  const inLeft = ({ joints }: Pick<ReturnType<typeof bareRig>, 'joints'>) => joints.leftarm.quaternion.clone().multiply(joints.lefthand.quaternion);

  it.each([['lion', 0], ['bow', 0], ['bull', 90]] as const)('the left arm is out for a %s, its ring round an upright grip, or a level one', async (what, level) => {
    const rig = await leaning(`own_${what}`);
    rig.animator.carry(BURDENS[what]);
    rig.animator.update(0.02);
    expect(THREE.MathUtils.radToDeg(inLeft(rig).angleTo(STRAIGHT))).toBeCloseTo(level, 3);
    expect(off(rig.joints.rightarm, AS_PLAYED)).toBeLessThan(1e-3);
    rig.animator.carry(null);
    rig.animator.update(0.02);
    expect(off(rig.joints.leftarm, AS_PLAYED)).toBeLessThan(1e-3);
  });

  it("a clip made for one with a shield has the arm its own way; the ring is turned to the King's upright grip", async () => {
    const rig = await leaning('own_swordswishwithshield');
    const played = AS_PLAYED.clone().multiply(AS_PLAYED);
    rig.animator.carry(BURDENS.bull); // (they were made for a shield with a level grip)
    rig.animator.update(0.02);
    expect(inLeft(rig).angleTo(played)).toBeLessThan(1e-3);
    rig.animator.carry(BURDENS.lion);
    rig.animator.update(0.02);
    expect(off(rig.joints.leftarm, AS_PLAYED)).toBeLessThan(1e-3);
    // a quarter further round its own fingers
    const further = played.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
    expect(inLeft(rig).angleTo(further)).toBeLessThan(1e-3);
  });

  it('hands that are put up go up, a shield on the arm or not', async () => {
    const rig = await leaning('own_yields');
    rig.animator.carry(BURDENS.bull);
    rig.animator.stand(HANDS_UP);
    rig.animator.update(0.02);
    expect(off(rig.joints.leftarm, turned(HANDS_UP.leftarm!))).toBeLessThan(1e-3);
    expect(off(rig.joints.rightarm, turned(HANDS_UP.rightarm!))).toBeLessThan(1e-3);
  });

  it("nor does it stay out through the longbow's own", async () => {
    const rig = await leaning('own_longbowshot');
    rig.animator.carry(BURDENS.bow);
    rig.animator.update(0.02);
    expect(off(rig.joints.leftarm, AS_PLAYED)).toBeLessThan(1e-3);
    expect(off(rig.joints.lefthand, AS_PLAYED)).toBeLessThan(1e-3);
  });
});
