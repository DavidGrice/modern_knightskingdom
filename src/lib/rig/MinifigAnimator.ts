// What moves a figure: the animation it plays, faded over from the last, looped or held at its end, and the limbs that go
// their own way whatever it plays.
import * as THREE from 'three';
import { CLIP_FPS, loadClip, turned, type Clip } from './clips';
import { BONES, type RigBone } from './joints';
import type { Burden, Stance } from './stances';

/** how long one animation fades into the next (seconds) */
const FADE = 0.18;

interface Bone {
  bone: RigBone;
  joint: THREE.Object3D;
  /** where it is when no animation moves it off its joint */
  at: THREE.Vector3;
  /** how it is turned by what is played: without a glance */
  posed: THREE.Quaternion;
  /** how it was turned, and where it was, as the playing animation was taken up */
  fromTurn: THREE.Quaternion;
  fromPlace: THREE.Vector3;
  /** how it is held instead of as the animation has it */
  held: THREE.Quaternion | null;
  /** or how much further round than there */
  further: THREE.Quaternion | null;
}

/** Built for a figure only by assembleRiggedMinifig. */
export class MinifigAnimator {
  timeScale = 1;
  /** how far the head is turned aside, on top of what it plays (radians, to the figure's left): somebody looks about, or
   *  after something */
  glance = 0;
  /** how fast they go about whatever it is they play: less than 1 with frost in their limbs */
  pace = 1;
  private clip: Clip;
  private clipName = '';
  private time = 0;
  private loop = true;
  private fade = 0;
  private onEnd: (() => void) | null = null;
  /** how many play() calls have been made: each takes its number, and one whose animation is still loading takes effect only
   *  if no later call has come in by the time its load is in */
  private calls = 0;
  /** the cue the playing animation was started on (see play()) */
  private cue: number | undefined;
  private readonly bones: readonly Bone[];
  private stance: Stance = {};
  private burden: Burden | null = null;
  private released = false;

  /** `joints` stand as the figure stands, and it stands at rest until it is told to play something */
  constructor(joints: Readonly<Record<RigBone, THREE.Object3D>>, rest: Clip) {
    this.bones = BONES.map((bone) => ({
      bone, joint: joints[bone], at: joints[bone].position.clone(), posed: new THREE.Quaternion(),
      fromTurn: new THREE.Quaternion(), fromPlace: new THREE.Vector3(), held: null, further: null,
    }));
    this.clip = rest;
    this.update(0);
  }

  /** the animation it plays; none before the first */
  get current() { return this.clipName; }

  /** Plays `name` once it is loaded, unless something else is asked for meanwhile: only the latest call counts, so one asked
   *  for while an earlier one's first load is still out is not overtaken by that one when it comes back. Asking for what it
   *  already plays changes its pace only, and counts as the latest, unless it comes on a new `cue`, which plays it again: a
   *  swing, swung again. It is started from the frame `from`. */
  async play(name: string, opts: { loop?: boolean; timeScale?: number; onEnd?: () => void; cue?: number; from?: number } = {}) {
    const call = ++this.calls;
    if (this.clipName === name && (opts.loop ?? true) === this.loop && opts.cue === this.cue) {
      this.timeScale = opts.timeScale ?? 1;
      return;
    }
    const clip = await loadClip(name);
    if (call !== this.calls) return;
    for (const { joint, posed, fromTurn, fromPlace } of this.bones) {
      fromTurn.copy(posed);
      fromPlace.copy(joint.position);
    }
    // (the first it plays is there at once: whoever lies on the ground as he comes into the picture did not just fall over)
    this.fade = this.clipName ? FADE : 0;
    this.clip = clip;
    this.clipName = name;
    this.cue = opts.cue;
    this.time = (opts.from ?? 0) / CLIP_FPS;
    this.loop = opts.loop ?? true;
    this.timeScale = opts.timeScale ?? 1;
    this.onEnd = opts.onEnd ?? null;
    this.settle();
  }

  /** holds some limbs in a way of their own from now on (stances.ts) */
  stand(stance: Stance | null) {
    this.stance = stance ?? {};
    this.settle();
  }

  /** puts something on the left arm (stances.ts's BURDENS), or takes it off */
  carry(burden: Burden | null) {
    this.burden = burden;
    this.settle();
  }

  /** Goes on in the middle of the step in which `other`'s figure is: whoever puts on another look is still the same one, and
   *  does not begin anew. */
  takeOver(other: MinifigAnimator) {
    const { clip, clipName, time, loop, timeScale, fade, onEnd, cue, stance, burden, glance, pace } = other;
    Object.assign(this, { clip, clipName, time, loop, timeScale, fade, onEnd, cue, stance, burden, glance, pace });
    for (const [k, { at, fromTurn, fromPlace }] of this.bones.entries()) {
      const was = other.bones[k];
      fromTurn.copy(was.fromTurn);
      fromPlace.copy(was.fromPlace).sub(was.at).add(at); // (their joints need not be at quite the same height)
    }
    this.settle();
    this.update(0);
  }

  /** Lets go of the figure: from now on whoever asked for it moves its joints, and no animation does. */
  release() { this.released = true; }

  /** which limbs go their own way while this animation plays */
  private settle() {
    const { stance, burden } = this;
    const known = burden?.known.test(this.clipName);
    const held: Stance = burden && !known ? { leftarm: burden.arm, lefthand: burden.hand, ...stance } : stance;
    for (const own of this.bones) {
      const turn = held[own.bone];
      own.held = turn ? turned(turn) : null;
      own.further = known && own.bone === 'lefthand' ? turned([0, 0, burden!.round]) : null;
    }
  }

  update(dt: number) {
    if (this.released) return;
    const { clip } = this;
    this.time += dt * this.timeScale * this.pace;
    this.fade = Math.max(0, this.fade - dt);
    let frame = this.time * CLIP_FPS;
    if (this.loop) frame %= clip.frames;
    else if (frame >= clip.frames - 1) {
      frame = clip.frames - 1;
      const ended = this.onEnd;
      this.onEnd = null;
      ended?.();
    }
    const i = Math.floor(frame), next = (i + 1) % clip.frames, between = frame - i;
    const taken = 1 - this.fade / FADE; // how far this animation has come in over the last
    for (const { bone, joint, at, posed, fromTurn, fromPlace, held, further } of this.bones) {
      const { turns, moves } = clip.bones[bone];
      if (held) turn.copy(held);
      else {
        // (three's types want plain lists of numbers here, and it takes any)
        THREE.Quaternion.slerpFlat(flat, 0, turns as never, 4 * i, turns as never, 4 * next, between);
        turn.fromArray(flat);
        if (further) turn.multiply(further);
      }
      place.copy(at);
      if (moves) place.add(move.fromArray(moves, 3 * i).lerp(to.fromArray(moves, 3 * next), between));
      if (taken < 1) {
        posed.copy(fromTurn).slerp(turn, taken);
        joint.position.copy(fromPlace).lerp(place, taken);
      } else {
        posed.copy(turn);
        joint.position.copy(place);
      }
      joint.quaternion.copy(posed);
      if (this.glance && bone === 'head') joint.rotateY(this.glance);
    }
  }
}

const flat = [0, 0, 0, 1], turn = new THREE.Quaternion();
const place = new THREE.Vector3(), move = new THREE.Vector3(), to = new THREE.Vector3();
