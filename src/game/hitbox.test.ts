import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SADDLE_Y } from '@/lib/horses';
import { measureHitBoxes, measureHorse, type RigJoint } from '@/lib/minifigRig';
import { standFigure, type Part } from '@/testing/figure';
import { feetOf, headY, hitboxes, hitTestCharacter, registerHitbox, unregisterHitbox } from './hitbox';

const HEAD: Part = { part: 'head', at: [0, 1.6, 0], half: [0.15, 0.15, 0.15] };
const TRUNK: Part = { part: 'body', at: [0, 1.1, 0], half: [0.2, 0.3, 0.15] };
const ARMS: Part[] = [
  { part: 'leftarm', at: [0.4, 1.1, 0], half: [0.1, 0.3, 0.1] },
  { part: 'rightarm', at: [-0.4, 1.1, 0], half: [0.1, 0.3, 0.1] },
];
const MAN = [HEAD, TRUNK, ...ARMS];
const spot = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** the part met on the way from a to b */
const met = (a: THREE.Vector3, b: THREE.Vector3) => hitTestCharacter('7', a, b)?.part ?? null;

afterEach(() => { unregisterHitbox('7'); });

describe('where on somebody a shot lands', () => {
  it('is the part that is drawn there, whichever way he looks', () => {
    for (let i = 0; i < 12; i++) {
      const yaw = (i / 12) * Math.PI * 2, feet = spot(30, 4, -20);
      // ahead of him, and to his left (facing.ts)
      const ahead = spot(-Math.sin(yaw), 0, -Math.cos(yaw)), left = spot(-Math.cos(yaw), 0, Math.sin(yaw));
      standFigure('7', feet, yaw, MAN);
      /** shot at from 5 m ahead of him: `side` metres to his left of his middle, `up` metres over his feet */
      const shotAt = (side: number, up: number) => {
        const over = feet.clone().addScaledVector(left, side).add(spot(0, up, 0));
        return met(over.clone().addScaledVector(ahead, 5), over.clone().addScaledVector(ahead, -5));
      };
      expect([shotAt(0.4, 1.1), shotAt(-0.4, 1.1), shotAt(0, 1.1), shotAt(0, 1.6)], `looking along ${yaw}`)
        .toEqual(['leftarm', 'rightarm', 'body', 'head']);
      // past his arm, over his head and between his feet there is nobody
      expect([shotAt(0.55, 1.1), shotAt(-0.55, 1.1), shotAt(0, 1.8), shotAt(0, 0.5)]).toEqual([null, null, null, null]);
    }
  });

  it('is where he was last drawn: he has moved, he is swinging his arm, he lies flat on his back', () => {
    const man = standFigure('7', spot(0, 0, 0), Math.PI, MAN); // (looking south, as his model does)
    const chest = () => met(spot(0, 1.1, 5), spot(0, 1.1, -5));
    expect(chest()).toBe('body');
    man.position.set(10, 6, 0);
    man.updateMatrixWorld(true);
    expect([chest(), met(spot(10, 7.1, 5), spot(10, 7.1, -5))]).toEqual([null, 'body']);
    // his left arm raised before him
    const arm = man.children[2];
    arm.position.z = 0.5;
    man.updateMatrixWorld(true);
    expect(met(spot(15, 7.1, 0.5), spot(5, 7.1, 0.5))).toBe('leftarm');
    // knocked over backwards: his head lies north of his feet, and nothing of him stands any more
    man.position.set(0, 0.2, 0);
    man.rotation.set(-Math.PI / 2, 0, 0);
    man.updateMatrixWorld(true);
    expect([chest(), met(spot(-5, 0.2, -1.6), spot(5, 0.2, -1.6)), met(spot(0, 5, -1.1), spot(0, 0, -1.1))]).toEqual([null, 'head', 'body']);
  });

  it('is the first of him that it meets, and nothing further off than it goes', () => {
    standFigure('7', spot(0, 0, 0), 0, MAN);
    // from his left, through that arm, his body and the other arm; from his right the other way about
    expect([met(spot(-5, 1.1, 0), spot(5, 1.1, 0)), met(spot(5, 1.1, 0), spot(-5, 1.1, 0))]).toEqual(['leftarm', 'rightarm']);
    expect(hitTestCharacter('7', spot(-5, 1.1, 0), spot(5, 1.1, 0))!.t).toBeCloseTo(0.45, 9); // his arm's outer side, at -0.5
    expect([met(spot(-5, 1.1, 0), spot(-0.6, 1.1, 0)), met(spot(0, 1.1, 0), spot(0, 1.1, 0))]).toEqual([null, null]);
    expect(met(spot(0, 1.1, 0), spot(0, 1.1, -5))).toBe('body'); // (he has walked into it)
    expect(hitTestCharacter('8', spot(-5, 1.1, 0), spot(5, 1.1, 0))).toBeNull(); // (nobody, or not loaded yet)
  });

  it('is on what is drawn of him, not in the air beside it: before his face, under a plume that bends forward', () => {
    const man = standFigure('7', spot(0, 0, 0), Math.PI, [HEAD]), head = man.children[0] as THREE.Group; // (looking south)
    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.9), (head.children[0] as THREE.Mesh).material);
    plume.position.y = 0.4;
    head.add(plume);
    registerHitbox('7', measureHitBoxes({ group: man, joints: { head } as unknown as Record<RigJoint, THREE.Group> }));
    const across = (y: number, z: number) => met(spot(-5, y, z), spot(5, y, z));
    // through his face, through the plume before it, and between the two
    expect([across(1.6, 0), across(2, 0.4), across(1.6, 0.4)]).toEqual(['head', 'head', null]);
    expect(hitTestCharacter('7', spot(0, 1.6, 5), spot(0, 1.6, -5))!.t).toBeCloseTo(0.485, 6); // his face, not the box
  });

  it('is on the part it all but touches, when it meets none', () => {
    standFigure('7', spot(0, 0, 0), Math.PI, MAN); // his arms reach from 0.3 to 0.5 m to both sides, his chest to 0.2
    const along = (x: number) => hitTestCharacter('7', spot(x, 1.1, 5), spot(x, 1.1, -5));
    expect([along(0.53)?.part, along(0.55)]).toEqual(['leftarm', null]);
    expect(along(0.53)!.at.x).toBeCloseTo(0.09, 9); // (it is as thick as that: it has him by its side)
    // 2 cm past the edge of his arm and into his side: that is where it goes in
    const pastArm = () => met(spot(1.484, 1.1, 1.712), spot(-0.016, 1.1, -0.288));
    expect(pastArm()).toBe('body');
    standFigure('7', spot(0, 0, 0), Math.PI, ARMS);
    expect(pastArm()).toBe('leftarm');
  });

  it('is told in the frame of the joint it is on, so that what sticks there goes with it', () => {
    const man = standFigure('7', spot(3, 1, -8), 0.7, MAN);
    const from = spot(3, 2.4, -2), to = spot(3, 1.8, -14), way = to.clone().sub(from).normalize();
    const { joint, at, way: pointing, t } = hitTestCharacter('7', from, to)!;
    const seen = () => [joint.localToWorld(at.clone()), pointing.clone().transformDirection(joint.matrixWorld)];
    const [where, along] = seen();
    expect(where.distanceTo(from.clone().lerp(to, t))).toBeLessThan(1e-9);
    expect(along.distanceTo(way)).toBeLessThan(1e-9);
    man.position.x += 2;
    man.updateMatrixWorld(true);
    expect(seen()[0].x - where.x).toBeCloseTo(2, 9);
  });
});

describe('a rider and his horse', () => {
  it('are both his to be hit, whichever is loaded first, and each has its place taken by another of its kind only', () => {
    const horse = () => measureHorse({ body: new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 3).translate(0, -0.5, 0))) });
    const shots = () => [met(spot(-5, 1.1, 0), spot(5, 1.1, 0)), met(spot(-5, -0.5, 0), spot(5, -0.5, 0))];
    standFigure('7', spot(0, 0, 0), 0, [TRUNK]);
    expect(shots()).toEqual(['body', null]);
    registerHitbox('7', horse());
    expect(shots()).toEqual(['body', 'horse']);
    standFigure('7', spot(0, 0, 0), 0, [HEAD]); // (he is drawn anew: with no trunk)
    expect(shots()).toEqual([null, 'horse']);
    registerHitbox('7', horse());
    expect([shots(), hitboxes['7'].map(({ part }) => part)]).toEqual([[null, 'horse'], ['head', 'horse']]);
    unregisterHitbox('7');
    expect(shots()).toEqual([null, null]);
  });
});

describe('where a foe stands', () => {
  it('is where his frame has put him: on the ground, up on a wall; and his head is over that, on a horse if he has one', () => {
    const at = { x: 4, z: 5 };
    expect(feetOf(at)).toEqual({ x: 4, y: 0, z: 5 }); // (before his first frame)
    expect(feetOf({ ...at, standY: 14.2 })).toEqual({ x: 4, y: 14.2, z: 5 });
    expect(feetOf({ ...at, standY: 1, postY: 4.1, elevated: true }).y).toBe(4.1);
    expect([headY({ mob: { standY: 2 } }), headY({ mob: { standY: 2 }, mountAsset: 'l7339231' })]).toEqual([3.8, expect.closeTo(3.8 + SADDLE_Y, 9)]);
  });
});
