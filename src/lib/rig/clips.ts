// The original's animations: loaded once each (and ahead of time on request), and made ready to play: how each bone is
// turned against the one it hangs from, and how far it is off its joint, frame by frame.
import * as THREE from 'three';
import { loadedOnce } from '../loadCache';
import { UNIT } from './figures';
import { BONES, type RigBone } from './joints';

/** the animations' own frame rate: one lasts `frames / CLIP_FPS` seconds at timeScale 1 */
export const CLIP_FPS = 15;

/** the one in which a figure stands at rest; it has no other name anywhere in the original */
const REST = 'anim_r_restpose';

/** A turn as the animations have it: a bearing, a pitch and a roll, in degrees. */
export type Turn = readonly [bearing: number, pitch: number, roll: number];

/** an animation as its file has it; it counts lengths in five-hundredths of a model file's unit */
interface ClipFile { num_frames: number; tracks: readonly { name: string; frames: readonly { pos: readonly number[]; rot: Turn }[] }[] }
const STEP = UNIT / 500;

export interface Clip {
  frames: number;
  /** by bone: its turns, four numbers to a frame (a quaternion); and, of a bone that does not stay at its joint, how far it
   *  is off it, three to a frame (metres) */
  bones: Readonly<Record<RigBone, { turns: Float32Array; moves: Float32Array | null }>>;
}

const readClip = loadedOnce(async (name): Promise<ClipFile> => {
  const answer = await fetch(`/assets/anims/${name}.json`);
  if (!answer.ok) throw new Error(`no animation "${name}" (${answer.status})`);
  return answer.json();
});

export const loadClip = loadedOnce(async (name) => {
  const [file, rest] = await Promise.all([readClip(name), readClip(REST)]);
  return readied(name, file, rest);
});

/** the pose a figure stands in */
export const loadRest = (): Promise<Clip> => loadClip(REST);

/** Starts loading an animation ahead of its first play(), so that play() finds it loaded and the figure takes it up at
 *  once rather than a load later. A failed load is play()'s to report. */
export function preloadClip(name: string): void {
  loadClip(name).catch(() => {});
}

const euler = new THREE.Euler();
const RADIANS = Math.PI / 180;

/** The same turn in our axes: the original's third goes the other way, into the picture. */
export function turned([bearing, pitch, roll]: Turn, into = new THREE.Quaternion()): THREE.Quaternion {
  return into.setFromEuler(euler.set(-pitch * RADIANS, -bearing * RADIANS, roll * RADIANS, 'YXZ'));
}

/** A bowman stands with his side to what he shoots at, and looks at it over his shoulder. The animation has him turn his
 *  head only, his body was turned by whatever played it: here his hips turn under him as his head does, so that he goes on
 *  looking ahead. */
const SIDEWAYS = 'anim_g_longbowshot';

/** (every animation of a minifigure has all of its bones; those of the horses and the dragon, and of what somebody holds,
 *  are passed over) */
function readied(name: string, { num_frames: frames, tracks }: ClipFile, rest: ClipFile): Clip {
  const turn = new THREE.Quaternion();
  const trackOf = (bone: RigBone, { tracks }: Pick<ClipFile, 'tracks'>) => tracks.find((track) => track.name === bone)?.frames;
  const ready = (bone: RigBone) => {
    const stands = trackOf(bone, rest)?.[0];
    const track = trackOf(bone, { tracks }) ?? [];
    const looks = name === SIDEWAYS && bone === 'hips' ? trackOf('head', { tracks }) : undefined;
    const turns = new Float32Array(4 * frames), moves = new Float32Array(3 * frames);
    for (let i = 0; i < frames; i++) {
      const { pos, rot } = track[i] ?? stands ?? { pos: [0, 0, 0], rot: [0, 0, 0] };
      // (as a quaternion: the original often writes the same turn with quite other numbers from one frame to the next, and
      // half way between those is a limb thrown about)
      turned(looks ? [rot[0] - looks[i].rot[0], rot[1], rot[2]] : rot, turn).toArray(turns, 4 * i);
      const off = stands?.pos ?? pos;
      moves.set([(pos[0] - off[0]) * STEP, (pos[1] - off[1]) * STEP, -(pos[2] - off[2]) * STEP], 3 * i);
    }
    return { turns, moves: moves.some((move) => Math.abs(move) > 1e-4) ? moves : null };
  };
  return { frames, bones: Object.fromEntries(BONES.map((bone) => [bone, ready(bone)])) as Clip['bones'] };
}
