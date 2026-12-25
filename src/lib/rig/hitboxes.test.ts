import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { RigJoint } from './joints';
import { UNIT } from '../scale';
import { GRAZE, measureHitBoxes, measureHorse } from './hitboxes';

vi.mock('../cloth', () => ({ isCloth: ({ name }: { name: string }) => name === 'flag' }));

/** a brick from `x`, `y`, `z` low to high, in the frame it is put in */
const brick = (x: [number, number], y: [number, number], z: [number, number]) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0]));
  mesh.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2);
  return mesh;
};

/** a little figure hung together as the real ones are (joints.ts's HANGS_FROM): its hips hold everything else */
function figure() {
  const joint = (y: number, ...made: THREE.Object3D[]) => {
    const g = new THREE.Group();
    g.position.y = y;
    return g.add(...made);
  };
  const joints = {
    hips: joint(0.6, brick([-0.2, 0.2], [0, 0.1], [-0.1, 0.1])),
    body: joint(0.1, brick([-0.25, 0.25], [0, 0.6], [-0.12, 0.12])),
    head: joint(0.6, brick([-0.1, 0.1], [0, 0.3], [-0.1, 0.1])),
    leftarm: joint(0.55, brick([0.25, 0.35], [-0.5, 0], [-0.05, 0.05])),
    leftleg: joint(0, brick([0.02, 0.18], [-0.6, 0], [-0.08, 0.08])),
    rightleg: new THREE.Group(), // (a donor without one)
  };
  joints.hips.add(joints.body, joints.leftleg, joints.rightleg);
  joints.body.add(joints.head, joints.leftarm);
  return { group: new THREE.Group().add(joints.hips), joints: joints as unknown as Record<RigJoint, THREE.Group> };
}
const rounded = ({ min, max }: THREE.Box3) => [...min.toArray(), ...max.toArray()].map((v) => +v.toFixed(6));

describe("a figure's hit boxes", () => {
  it('are one round each of its parts, in the frame of the joint it hangs from, with a little room round it', () => {
    const rig = figure(), boxes = measureHitBoxes(rig);
    expect(Object.fromEntries(boxes.map((b) => [b.part, rounded(b.box)]))).toEqual({
      // down to where the next joint begins, and no further: the whole man hangs from his hips
      hips: [-0.24, -0.04, -0.14, 0.24, 0.14, 0.14],
      body: [-0.29, -0.04, -0.16, 0.29, 0.64, 0.16],
      head: [-0.14, -0.04, -0.14, 0.14, 0.34, 0.14],
      leftarm: [0.21, -0.54, -0.09, 0.39, 0.04, 0.09],
      leftleg: [-0.02, -0.64, -0.12, 0.22, 0.04, 0.12],
    });
    for (const { part, joint, meshes } of boxes) {
      const own = rig.joints[part as RigJoint];
      expect(joint).toBe(own);
      expect(meshes).toEqual([own.children[0]]);
    }
  });

  it('are the same wherever the figure stands as it is measured, and whichever way it is turned', () => {
    const stand = measureHitBoxes(figure()), rig = figure(), parent = new THREE.Group();
    parent.position.set(2444, 15, 1072);
    parent.rotation.y = 2.1;
    parent.add(rig.group);
    expect(measureHitBoxes(rig).map((b) => rounded(b.box))).toEqual(stand.map((b) => rounded(b.box)));
  });

  it("take a hand to its arm, and have room for it whichever way the wrist is turned; what is in it is no part of him", () => {
    const rig = figure(), wrist = new THREE.Group(), held = new THREE.Group();
    wrist.position.set(0.3, -0.5, 0.1);
    const hand = brick([-0.05, 0.05], [-0.04, 0.08], [0, 0.2]);
    rig.joints.leftarm.add(wrist.add(hand));
    const boxes = measureHitBoxes({ ...rig, joints: { ...rig.joints, lefthand: wrist } });
    wrist.add(held.add(brick([-0.02, 0.02], [-1, 1], [0.1, 0.14])));
    expect(boxes.map((b) => b.part)).toEqual(['head', 'body', 'hips', 'leftarm', 'leftleg']);
    const { box, meshes, joint } = boxes.find((b) => b.part === 'leftarm')!;
    expect(meshes).toEqual([rig.joints.leftarm.children[0], hand]);
    const at = hand.geometry.getAttribute('position');
    for (const turn of [[0, 0, 0], [0.7, 1, -2], [-1.5, 0, 0.4], [3, 0, 0], [0, 1.6, 1.6]]) {
      wrist.rotation.fromArray(turn as [number, number, number]);
      rig.group.updateMatrixWorld(true);
      for (let i = 0; i < at.count; i++) {
        const corner = joint.worldToLocal(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(hand.matrixWorld));
        expect(box.containsPoint(corner), `${turn}`).toBe(true);
      }
    }
    // (and no more room than that takes: a bowl of a hand's length round the wrist)
    expect(box.max.x).toBeLessThan(0.3 + 0.23 + 0.05);
  });

  it('take in the parts of a part: a helmet on the head', () => {
    const rig = figure(), helmet = new THREE.Group();
    helmet.position.y = 0.3;
    rig.joints.head.add(helmet.add(brick([-0.12, 0.12], [-0.1, 0.1], [-0.12, 0.12])));
    const head = measureHitBoxes(rig).find((b) => b.part === 'head')!;
    expect(rounded(head.box)).toEqual([-0.16, -0.04, -0.16, 0.16, 0.44, 0.16]);
    expect(head.meshes).toHaveLength(2);
  });
});

describe("a horse's hit boxes", () => {
  it('are one round each of its parts, wherever it stands, and none round a flag that it carries', () => {
    // (as lib/propRig.ts takes it apart: each part round its own middle, in units of its file)
    const part = (at: [number, number, number], ...made: THREE.Object3D[]) => {
      const g = new THREE.Group();
      g.position.set(...at);
      return g.add(...made);
    };
    const trunk = brick([-8, 8], [-10, 10], [-30, 30]), pole = brick([-1, 1], [-40, 40], [-1, 1]), leg = brick([-3, 3], [-8, 8], [-4, 4]);
    const parts = {
      body: part([8, -30, 40], trunk, pole),
      'leg_upper#0': part([4, -10, 25], leg),
      flag: part([24, -75, 80], Object.assign(brick([-4, 4], [-19, 19], [-32, 32]), { name: 'flag' })),
    };
    const horse = new THREE.Group().add(...Object.values(parts));
    horse.scale.setScalar(UNIT);
    horse.rotation.set(Math.PI, 0.7, 0);
    horse.position.set(4, 5, 6);
    const boxes = measureHorse(parts), room = GRAZE / UNIT;
    expect(boxes.map(({ part: of, joint, meshes }) => [of, joint, meshes])).toEqual([['horse', parts.body, [trunk, pole]], ['horse', parts['leg_upper#0'], [leg]]]);
    const drawn = [[-8, -40, -30, 8, 40, 30], [-3, -8, -4, 3, 8, 4]];
    expect(boxes.map(({ box }) => rounded(box))).toEqual(drawn.map((box) => box.map((v, i) => +(v + (i < 3 ? -room : room)).toFixed(6))));
  });
});
