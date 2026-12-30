import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { UNIT } from '../scale';
import { figureInFile, intoBone, jointsOf, type FigureInFile } from './figures';
import table from './figures.generated.json';
import { BONES, HANGS_FROM, type RigBone } from './joints';
import { MOULDS, type Mould } from './moulds';

const FIGURES = Object.entries(table) as unknown as [name: string, figure: FigureInFile][];
const LEGS: RigBone[] = ['leftleg', 'rightleg', 'leftfoot', 'rightfoot'];

describe("the original's minifigures, worked out from their files", () => {
  it('are 27, each with all its bones; the Queen has no legs under her gown', () => {
    expect(FIGURES).toHaveLength(27);
    for (const [name, figure] of FIGURES) {
      const missing = BONES.filter((bone) => !figure[bone]);
      expect(missing.sort(), name).toEqual(name.startsWith('minifigqueenleonora') ? [...LEGS].sort() : []);
      for (const hand of ['lefthand', 'righthand'] as const) expect(figure[hand]!.grip, `${name}, ${hand}`).toHaveLength(3);
      for (const { turn } of Object.values(figure)) if (turn) expect(Math.hypot(...turn), name).toBeCloseTo(1, 5);
    }
  });

  it('have no part twice', () => {
    for (const [name, figure] of FIGURES) {
      const parts = Object.values(figure).flatMap((bone) => [...bone.parts, ...bone.holds ?? []]);
      expect(new Set(parts).size, name).toBe(parts.length);
    }
  });

  // so a head of one fits the body of another, and one animation moves them all
  it('hang together alike, all but the skeleton', () => {
    const richard = jointsOf(table.minifigrichardstrong03);
    for (const [name, figure] of FIGURES) {
      if (name === 'minifigskeleton00') continue;
      const joints = jointsOf(figure);
      for (const bone of BONES) {
        const joint = joints[bone], his = richard[bone]!;
        if (!joint) continue;
        // (she stands higher on her gown than a man on his legs, and her arms are set a little forward)
        const own = name.startsWith('minifigqueenleonora') && ['hips', 'leftarm', 'rightarm'].includes(bone);
        expect(joint.at.distanceTo(his.at), `${name}, ${bone}`).toBeLessThan(own ? 0.15 : 0.002);
        if (his.grip) expect(joint.grip!.distanceTo(his.grip), `${name}, ${bone}`).toBeLessThan(0.002);
      }
    }
  });

  it('stand about the middle of their feet: hips over it, arms out to either side, the ring of a hand before the wrist', () => {
    const { hips, body, head, leftarm, rightarm, lefthand } = jointsOf(table.minifigrichardstrong03);
    expect([hips!.at.x, hips!.at.z]).toEqual([0, 0]);
    expect(hips!.at.y + body!.at.y + head!.at.y).toBeCloseTo(1.3, 1); // of a man 1.75 m tall
    expect(leftarm!.at.x).toBeGreaterThan(0.25); // (his left is at +x)
    expect(rightarm!.at.x).toBeLessThan(-0.25);
    expect(lefthand!.grip!.z).toBeCloseTo(0.175, 3);
  });

  it('are asked for by name, and one that is none of them is said to be so', async () => {
    expect(await figureInFile('minifigkingleo00')).toEqual(table.minifigkingleo00);
    await expect(figureInFile('oc6032')).rejects.toThrow('"oc6032" is not one of the original\'s minifigures');
  });
});

describe("a figure's file taken into the frame of a bone", () => {
  const at = [16, -20, 24];
  const [left, up, ahead] = [[1, 0, 0], [0, -1, 0], [0, 0, -1]]; // (a file's heights grow downwards)
  const from = ([x, y, z]: number[], bone = { at, parts: [] }) => new THREE.Vector3(at[0] + x, at[1] + y, at[2] + z).applyMatrix4(intoBone(bone)).toArray();
  it('is in metres from its joint: x to the left, y up, z ahead', () => {
    expect([from([0, 0, 0]), from(left), from(up), from(ahead)].map((p) => p.map((n) => +n.toFixed(6) + 0)))
      .toEqual([[0, 0, 0], [UNIT, 0, 0], [0, UNIT, 0], [0, 0, UNIT]].map((p) => p.map((n) => +n.toFixed(6))));
  });
  it('is turned back by as much as the bone is turned there', () => {
    const quarter = Math.SQRT1_2; // about x, a file's: what is upright in the bone lies along the file's z
    const upright = from([0, 0, 1], { at, turn: [quarter, 0, 0, quarter], parts: [] } as never);
    expect(upright.map((n) => +n.toFixed(6) + 0)).toEqual([0, -+UNIT.toFixed(6), 0]);
  });
});

describe('what the figures hold and wear', () => {
  it('is in the hand that has it in the original: a bow, its arrow and a shield in the left, all else in the right; what is worn is on the head or the body', () => {
    const LEFT: Mould[] = ['bow', 'arrow', 'lionshield', 'bullshield'];
    const WORN: Partial<Record<Mould, RigBone>> = { helmet: 'head', hood: 'head', horns: 'head', knightly: 'body', gilded: 'body', royal: 'body' };
    for (const [mould, [name, part]] of Object.entries(MOULDS) as [Mould, readonly [keyof typeof table, number]][]) {
      const figure = table[name] as unknown as FigureInFile, on = WORN[mould];
      if (on) expect(figure[on]!.parts, mould).toContain(part);
      else expect(figure[LEFT.includes(mould) ? 'lefthand' : 'righthand']!.holds, mould).toContain(part);
    }
  });
  it('hangs from the bones in their order: each after the one it hangs from', () => {
    for (const bone of BONES) {
      const parent = HANGS_FROM[bone];
      if (parent) expect(BONES.indexOf(parent), bone).toBeLessThan(BONES.indexOf(bone));
    }
  });
});
