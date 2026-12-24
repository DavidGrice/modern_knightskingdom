'use client';
// CLN-29 · a rigged minifig's animator: the clip it plays, cross-faded, looped or held, applied to the joints as
// rotation deltas from the rest pose (the SMO axes' signs below).
import * as THREE from 'three';
import { CLIP_FPS, loadClip, type AnimClip, type AnimFrame } from './clips';
import { JOINTS, type RigJoint } from './joints';

// Axis mapping from anim rot triples to three.js euler (order YXZ), tuned
// against the walk/greet cycles: rot[0]→yaw, rot[1]→pitch, rot[2]→roll.
const SIGN_X = -1; // pitch (arm/leg swing)
const SIGN_Y = -1; // bearing (head turn)
const SIGN_Z = 1;  // roll

const FPS = CLIP_FPS;
const FADE = 0.18;

/** Exported for its tests; built for a figure only by assembleRiggedMinifig. */
export class MinifigAnimator {
  private clip: AnimClip | null = null;
  private clipName = '';
  private time = 0;
  private loop = true;
  private fade = 0;
  private blendFrom = new Map<RigJoint, THREE.Euler>();
  /** how high the figure's hips are as it stands */
  private hipsBaseY: number;
  /** the hips' height as the playing clip was taken up, cross-faded from as its rotations are */
  private hipsFromY = 0;
  private onEnd: (() => void) | null = null;
  /** how many play() and stop() calls have been made: each takes its number, and a play() whose clip is still loading
   *  takes effect only if no later call has come in by the time its load is in */
  private calls = 0;
  /** the cue the playing clip was started on (G-10: see play()) */
  private cue: number | undefined;
  timeScale = 1;

  constructor(
    private joints: Record<RigJoint, THREE.Group>,
    private rest: Map<string, AnimFrame>,
  ) {
    this.hipsBaseY = joints.hips.position.y;
  }

  get current() { return this.clipName; }

  /** Plays `name` once its clip is loaded — unless another play() or a stop() has been called meanwhile: only the latest
   *  call counts, so a clip asked for while an earlier one's first load is still out is not overtaken by that one when
   *  it comes back (ROADMAP.md, "a figure's clip asked for before another's load had come back ended on the older
   *  one"). Asking for the clip it already plays changes nothing, and counts as the latest — G-10: unless it comes on a
   *  new `cue`, which plays it again (a swing, swung again); and a clip is started from frame `from` (0 by default). */
  async play(name: string, opts: { loop?: boolean; timeScale?: number; onEnd?: () => void; cue?: number; from?: number } = {}) {
    const call = ++this.calls;
    if (this.clipName === name && (opts.loop ?? true) === this.loop && opts.cue === this.cue) return;
    const clip = await loadClip(name);
    if (call !== this.calls) return;
    // snapshot current pose for crossfade
    this.blendFrom.clear();
    for (const j of JOINTS) this.blendFrom.set(j, this.joints[j].rotation.clone());
    this.hipsFromY = this.joints.hips.position.y;
    this.clip = clip;
    this.clipName = name;
    this.cue = opts.cue;
    this.time = (opts.from ?? 0) / FPS;
    this.fade = FADE;
    this.loop = opts.loop ?? true;
    this.timeScale = opts.timeScale ?? 1;
    this.onEnd = opts.onEnd ?? null;
  }

  stop() {
    this.calls++;
    this.clip = null;
    this.clipName = '';
    for (const j of JOINTS) this.joints[j].rotation.set(0, 0, 0);
    this.joints.hips.position.y = this.hipsBaseY;
  }

  update(dt: number) {
    if (!this.clip) return;
    this.time += dt * this.timeScale;
    if (this.fade > 0) this.fade = Math.max(0, this.fade - dt);
    const frames = this.clip.num_frames;
    let ft = this.time * FPS;
    if (this.loop) {
      ft %= frames;
    } else if (ft >= frames - 1) {
      ft = frames - 1;
      const done = this.onEnd;
      this.onEnd = null;
      if (done) done();
    }
    const i0 = Math.floor(ft) % frames;
    const i1 = (i0 + 1) % frames;
    const a = ft - Math.floor(ft);
    const blend = this.fade > 0 ? 1 - this.fade / FADE : 1;

    for (const track of this.clip.tracks) {
      const j = track.name as RigJoint;
      const joint = this.joints[j];
      if (!joint || !JOINTS.includes(j)) continue;
      const rest = this.rest.get(track.name);
      if (!rest) continue;
      const f0 = track.frames[i0];
      const f1 = track.frames[i1];
      const rot = (k: number) => {
        const v = f0.rot[k] + (f1.rot[k] - f0.rot[k]) * a - rest.rot[k];
        return (v * Math.PI) / 180;
      };
      const target = new THREE.Euler(SIGN_X * rot(1), SIGN_Y * rot(0), SIGN_Z * rot(2), 'YXZ');
      if (blend < 1) {
        const from = this.blendFrom.get(j)!;
        joint.rotation.set(
          from.x + (target.x - from.x) * blend,
          from.y + (target.y - from.y) * blend,
          from.z + (target.z - from.z) * blend,
        );
        joint.rotation.order = 'YXZ';
      } else {
        joint.rotation.copy(target);
      }
      // The hips are at the same share of the figure's own hip height as the clip has them of the rest pose's: a man lying
      // (1825 of 5800) lies on the ground, a leap goes as high as the clip's own, and a runner comes down on his feet. (By
      // the scale of the parts, not of the hips, all of it was five times too much: King Leo congratulated the man he had
      // knighted from 2.7 m up, and whoever ran was in the ground up to his belt at one step and 0.6 m over it at the
      // next.) Cross-faded from the height they were at, as the rotations are: from the rest height, a man lying at the end
      // of a fall leapt up to it and sank again as the stand from it came in.
      if (j === 'hips') {
        const y = this.hipsBaseY * ((f0.pos[1] + (f1.pos[1] - f0.pos[1]) * a) / rest.pos[1]);
        joint.position.y = this.hipsFromY + (y - this.hipsFromY) * blend;
      }
    }
  }
}
