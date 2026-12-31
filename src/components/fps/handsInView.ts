// First person: where the player's own two hands are, with whatever they hold, and how they go as the player walks,
// strikes, blocks and draws a bow. Viewmodel.tsx draws them.
//
// All of it is seen from the eyes, in the frame of a figure there: metres to its left, up, and the way it looks. Turns are in
// the animations' own numbers (lib/rig/clips.ts).
import * as THREE from 'three';
import type { PlayerHolds } from '@/game/inHand';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { turned, type Turn } from '@/lib/rig/clips';
import { ARROW_OVER, nockAt } from '../character/gear/bowString';

type Spot = readonly [left: number, up: number, ahead: number];

/** One hand in the view. What it holds is where this says, and the arm is what reaches it. */
interface Pose { at: THREE.Vector3; thing: THREE.Quaternion; arm: THREE.Quaternion }

/** `at`: where the ring of its fingers is, through which goes whatever it holds; `thing`: how that is turned, upright and
 *  its front ahead at 0; `arm`: which way the forearm comes to it, straight ahead at 0. The wrist gives way. */
const pose = (at: Spot, thing: Turn, arm: Turn): Pose => ({ at: new THREE.Vector3(...at), thing: turned(thing), arm: turned(arm) });

/** A way of holding something: where it is, where at the far end of a blow with it, or a stroke of work, and how long that
 *  takes out and back (seconds). */
interface Way { held: Pose; struck: Pose; lasts: number }
const way = (held: Pose, struck = held, lasts = 0.4): Way => ({ held, struck, lasts });

const RIGHT = {
  fists: way(pose([-0.5, -0.4, 0.95], [-35, 25, -40], [-35, 25, 0]), pose([-0.2, -0.24, 1.25], [-35, 38, -60], [-35, 38, 0])),
  sword: way(pose([-0.46, -0.38, 1], [-18, -28, -16], [-25, 25, 0]), pose([-0.06, -0.36, 1], [38, 46, -96], [30, 48, 0]), 0.45),
  axe: way(pose([-0.46, -0.4, 1], [-12, -36, -5], [-30, 25, 0]), pose([-0.3, -0.42, 0.85], [-14, -84, 0], [-70, 12, 0]), 0.45),
  pickaxe: way(pose([-0.46, -0.42, 1], [-10, -42, -4], [-30, 25, 0]), pose([-0.3, -0.42, 0.85], [-14, -90, 0], [-70, 12, 0]), 0.45),
  hammer: way(pose([-0.44, -0.36, 1], [-15, -16, -12], [-30, 25, 0]), pose([-0.3, -0.4, 0.85], [-14, -86, 0], [-70, 12, 0]), 0.45),
  rod: way(pose([-0.42, -0.42, 1], [-4, -48, 0], [-30, 20, 0]), pose([-0.42, -0.4, 1], [-4, -40, 0], [-30, 26, 0]), 1.6),
  halberd: way(pose([-0.46, -0.42, 1], [-88, 2, 57], [-80, 6, 0]), pose([-0.2, -0.42, 0.85], [-140, 2, 64], [-70, 15, 0]), 0.75),
  spear: way(pose([-0.4, -0.38, 0.9], [-2, 95, 180], [-30, 40, 0]), pose([-0.18, -0.28, 1.4], [-3, 93, 180], [-25, 42, 0]), 0.55),
  /** under the arm of a rider */
  couched: way(pose([-0.42, -0.46, 0.75], [2, 92, 180], [-25, 30, 0]), pose([-0.36, -0.42, 1], [0, 91, 180], [-25, 32, 0]), 0.55),
  crossbow: way(pose([-0.42, -0.56, 0.95], [-6, 2, -12], [-12, 12, 0]), pose([-0.42, -0.53, 0.8], [-6, 9, -12], [-12, 16, 0]), 0.35),
  /** a crossbow brought up before the eye */
  aimed: way(pose([0, -0.55, 0.75], [0, 0, 0], [0, 6, 0]), pose([0, -0.53, 0.6], [0, 6, 0], [0, 10, 0]), 0.35),
  lance: way(pose([-0.42, -0.5, 0.7], [32, 2, 0], [0, 14, 0])),
} as const satisfies Record<string, Way>;

const LEFT = {
  empty: way(pose([0.5, -0.4, 0.95], [35, 25, 40], [35, 25, 0])),
  /** under the stock of a crossbow at the eye */
  under: way(pose([0.1, -0.64, 1.15], [60, 10, 50], [60, 10, 0])),
  shield: way(pose([0.56, -0.48, 0.95], [35, 5, 0], [35, 15, 0])),
  /** down beside the saddle, with a lance in the other hand: whoever comes at one does so on this side */
  aside: way(pose([0.64, -0.74, 0.95], [35, 5, 0], [35, 15, 0])),
  /** up against a blow */
  blocks: way(pose([0.4, -0.26, 0.95], [18, 0, 0], [25, 10, 0])),
  /** ...and up against one that is to land under it, where it leaves the view of him free */
  guards: way(pose([0.52, -0.55, 0.95], [25, 5, 0], [30, 12, 0])),
  /** (a bow is jolted as the arrow leaves it) */
  bow: way(pose([0.24, -0.44, 1.1], [90, 0, 24], [55, 25, 0]), pose([0.22, -0.42, 1.16], [90, 0, 18], [55, 28, 0]), 0.35),
  /** up to shoot */
  draws: way(pose([0.15, -0.45, 1.2], [90, 0, 15], [55, 25, 0]), pose([0.14, -0.43, 1.26], [90, 0, 10], [55, 28, 0]), 0.35),
} as const satisfies Record<string, Way>;

/** how the right arm comes to the string of a bow */
const TO_STRING = turned([-75, 35, 0]);

/** what the player is about */
export interface Doing {
  /** how fast they walk (m/s); 0 off the ground */
  speed: number;
  /** seconds since their last blow or shot */
  struck: number;
  /** whether they are at work, and strike again and again: felling a tree, building */
  works: boolean;
  blocks: boolean;
  aims: boolean;
  rides: boolean;
  /** how far a bow is drawn, 0 to 1 */
  drawn: number;
}

/** the share of its time that a stroke takes to go out; it comes back in the rest */
const OUT = 0.28;
/** how far out a stroke is, 0 to 1, when `t` of its time is past, 0 to 1 */
export function reachOfStroke(t: number): number {
  if (!(t > 0 && t < 1)) return 0;
  return t < OUT ? Math.sin((t / OUT) * Math.PI / 2) : (1 + Math.cos(((t - OUT) / (1 - OUT)) * Math.PI)) / 2;
}
/** at work one stroke follows another after so many times as long as it takes */
const AGAIN = 1.5;

/** how quickly a hand goes over from one way to another: by this share of what is left of it, each second */
const SETTLES = 12;
/** from how far under its place something newly taken in hand comes up (m) */
const COMES_UP = 0.6;

/** Walking: how far an arm swings at a run (radians), empty and with something in its hand; how far both sink at every step
 *  (m); how far on the steps are after a second (radians, π to a step), at a walk and at a run. */
const SWING = { empty: 0.3, laden: 0.07 }, SINK = 0.016, STEPS = { walk: 7.5, run: 11 }, RUN = 7;

/** One of a figure's two arms: where its shoulder is, how it is turned there, and how its hand is turned on it. */
class Arm {
  private readonly shoulder = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly wrist = new THREE.Quaternion();
  constructor(private readonly arm: THREE.Object3D, private readonly hand: THREE.Object3D, private readonly grip: THREE.Object3D) {}

  /** goes `share` of the way to a pose: 1 is there at once */
  go({ at, thing, arm }: Pose, share: number): void {
    wrist.copy(arm).invert().multiply(thing);
    this.shoulder.lerp(this.shoulderFor(at, arm, wrist), share);
    this.turn.slerp(arm, share);
    this.wrist.slerp(wrist, share);
  }

  /** down from where it is */
  drop(): void { this.shoulder.y -= COMES_UP; }

  /** Puts the figure's arm there, `out` of the way (0 to 1) to where a stroke takes it, swung ahead by so much (radians) and
   *  sunk by so much. */
  show({ at, thing, arm }: Pose, out: number, swing: number, sink: number): void {
    wrist.copy(arm).invert().multiply(thing);
    this.arm.position.copy(this.shoulder).lerp(this.shoulderFor(at, arm, wrist), out);
    this.arm.position.y -= sink;
    this.arm.quaternion.copy(this.turn).slerp(arm, out).premultiply(swung.setFromAxisAngle(ACROSS, swing));
    this.hand.quaternion.copy(this.wrist).slerp(wrist, out);
  }

  private shoulderFor(at: THREE.Vector3, arm: THREE.Quaternion, wrist: THREE.Quaternion): THREE.Vector3 {
    return shoulder.copy(this.grip.position).applyQuaternion(wrist).add(this.hand.position).applyQuaternion(arm).negate().add(at);
  }

  /** where the ring of its fingers is shown, and how what goes through it is turned */
  ring(at: THREE.Vector3, thing: THREE.Quaternion): void {
    at.copy(this.grip.position).applyQuaternion(this.hand.quaternion).add(this.hand.position)
      .applyQuaternion(this.arm.quaternion).add(this.arm.position);
    thing.copy(this.arm.quaternion).multiply(this.hand.quaternion);
  }
}
const ACROSS = new THREE.Vector3(1, 0, 0);
const wrist = new THREE.Quaternion(), swung = new THREE.Quaternion(), shoulder = new THREE.Vector3();
const string: Pose = { at: new THREE.Vector3(), thing: new THREE.Quaternion(), arm: TO_STRING }, nock = new THREE.Vector3();

/** The two arms of a figure as its own eyes see them, from frame to frame. */
export class HandsInView {
  private readonly right: Arm;
  private readonly left: Arm;
  /** what either holds, to know when that changes */
  private has: PlayerHolds['has'] | null = null;
  private carries: 'nothing' | 'shield' | 'bow' | null = null;
  /** seconds since a stroke of work was last begun */
  private worked = Infinity;
  private steps = 0;
  /** how much of a run they are at, 0 to 1 */
  private pace = 0;

  constructor({ joints, grips }: Pick<RiggedMinifig, 'joints' | 'grips'>) {
    this.right = new Arm(joints.rightarm, joints.righthand, grips.right);
    this.left = new Arm(joints.leftarm, joints.lefthand, grips.left);
  }

  update(dt: number, { has, shield }: Pick<PlayerHolds, 'has' | 'shield'>, { speed, struck, works, blocks, aims, rides, drawn }: Doing): void {
    const settled = 1 - Math.exp(-SETTLES * dt);
    this.pace += (Math.min(1, speed / RUN) - this.pace) * settled;
    this.steps += dt * (speed > 5 ? STEPS.run : STEPS.walk);
    const swing = Math.sin(this.steps) * this.pace, sink = Math.abs(swing) * SINK;

    const bow = has === 'longbow', carries = bow ? 'bow' : shield ? 'shield' : 'nothing';
    const left = LEFT[bow ? (aims || drawn > 0 ? 'draws' : 'bow') : shield ? (has === 'lance' ? (blocks ? 'guards' : 'aside') : blocks ? 'blocks' : 'shield')
      : has === 'crossbow' && aims ? 'under' : 'empty'];
    this.left.go(left.held, carries === this.carries ? settled : 1);
    if (carries !== this.carries) this.left.drop();
    this.left.show(left.struck, reachOfStroke(struck / left.lasts), -swing * SWING[carries === 'nothing' ? 'empty' : 'laden'], sink);
    this.carries = carries;

    if (bow) {
      // at its string, wherever the left hand has the bow
      this.left.ring(string.at, string.thing);
      string.at.add(nock.set(nockAt(drawn), ARROW_OVER, 0).applyQuaternion(string.thing));
      this.right.go(string, 1);
      this.right.show(string, 0, 0, 0);
    } else {
      const { held, struck: to, lasts } = RIGHT[has === 'crossbow' && aims ? 'aimed' : has === 'spear' && rides ? 'couched' : has];
      this.right.go(held, has === this.has ? settled : 1);
      if (has !== this.has) this.right.drop();
      // (a stroke of work that was begun is finished)
      this.worked = works && !(this.worked < lasts * AGAIN) ? 0 : this.worked + dt;
      const out = Math.max(reachOfStroke(struck / lasts), reachOfStroke(this.worked / lasts));
      this.right.show(to, out, swing * SWING[has === 'fists' ? 'empty' : 'laden'], sink);
    }
    this.has = has;
  }
}
