// The small lion flags of King Leo's castle, hung from their bars.
//
// Four pieces of that castle have one on the battlements: a board with two clips, made to hang from a bar that sticks out
// of the wall, as the original game's own pictures of the pieces show it. In their files, the .glb and the OBJ alike, it
// stands on its head instead, with its clips under it and holding nothing. Half a turn puts the clips on the bar and the
// lion on its feet.
import type * as THREE from 'three';

/** where the bar is, in the file's own units (eight a stud), whose heights grow downwards: from `x` two studs eastwards */
interface Bar { x: number; y: number; z: number }

const BARS: Partial<Record<string, Bar>> = {
  'oc6098-3': { x: 24, y: -95.2, z: 4 },
  'oc6098-4': { x: 24, y: -95.2, z: 4 },
  oc6098b1: { x: 80, y: -34.4, z: 4 },
  oc6098b3: { x: 24, y: -207.2, z: 20 },
};
const LENGTH = 16;
/** the clips are so far below the bar in the file, and the board's far edge a little above it */
const CLIPS = 16;

/** whether a corner of the model is one of the flag's, and not the bar's or of the two arms that hold it */
function isFlags(bar: Bar, x: number, y: number, z: number): boolean {
  const below = y - bar.y;
  return x > bar.x - 0.1 && x < bar.x + LENGTH + 0.1 && Math.abs(z - bar.z) < 2.5
    && below > -4.5 && below < CLIPS + 2.5 && Math.abs(below) > 3;
}

const hung = new WeakSet<THREE.Object3D>();

/** Hangs the lion flag of `model`, which was read from the file called `name`, if it is one of those pieces: once, however
 *  often it is asked. Any other model is left as it is. */
export function hangFlags(name: string, model: THREE.Object3D): void {
  const bar = BARS[name];
  if (!bar || hung.has(model)) return;
  hung.add(model);
  const middle = bar.y + CLIPS / 2;
  model.traverse((o) => {
    const { position, normal } = (o as THREE.Mesh).geometry?.attributes ?? {};
    if (!position) return;
    for (let i = 0; i < position.count; i++) {
      if (!isFlags(bar, position.getX(i), position.getY(i), position.getZ(i))) continue;
      position.setY(i, 2 * middle - position.getY(i));
      position.setZ(i, 2 * bar.z - position.getZ(i));
      normal?.setY(i, -normal.getY(i));
      normal?.setZ(i, -normal.getZ(i));
    }
  });
}
