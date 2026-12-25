// The two passes in which a piece is drawn that one sees through: what is in front, and then the tone on that alone.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PASS, seeThrough, TONES, type Tone } from './seeThrough';

const ALL = Object.keys(TONES) as Tone[];
const passes = (tone: Tone, under?: boolean) => Object.values(seeThrough(tone, under)) as THREE.MeshLambertMaterial[];

describe('a piece that one sees through', () => {
  it('has what is in front of it found out first, of which nothing is painted, and is painted there and nowhere else', () => {
    for (const tone of ALL) {
      const [front, tint] = passes(tone);
      expect([front.colorWrite, front.depthWrite], 'its front').toEqual([false, true]);
      expect([tint.colorWrite, tint.depthWrite, tint.depthTest], 'its tone').toEqual([true, false, true]);
      expect([tint.opacity < 1, tint.opacity > 0.5]).toEqual([true, true]);
    }
    expect(PASS.front).toBeLessThan(PASS.tone);
    expect(PASS.tone).toBeLessThan(PASS.marks);
  });

  it('has both drawn after all that is solid, and equally far off: or what is painted would not lie on what was found out', () => {
    for (const under of [false, true]) {
      const [front, tint] = passes('free', under);
      const alike = (m: THREE.MeshLambertMaterial) => [m.type, m.transparent, m.side, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits];
      expect(alike(tint)).toEqual(alike(front));
      expect(front.transparent).toBe(true); // (three draws what is not so before all that is, whatever its order)
    }
  });

  it('is seen before something solid in the same place, or not at all if it is under that', () => {
    expect(passes('planned').every((m) => m.polygonOffset && m.polygonOffsetFactor < 0 && m.polygonOffsetUnits < 0)).toBe(true);
    expect(passes('planned', true).every((m) => m.polygonOffset && m.polygonOffsetFactor > 0 && m.polygonOffsetUnits > 0)).toBe(true);
  });

  it('is in one tone with every other that is told the same of, and in another than all the rest', () => {
    for (const tone of ALL) expect(seeThrough(tone)).toBe(seeThrough(tone));
    expect(seeThrough('planned', true)).not.toBe(seeThrough('planned'));
    expect(new Set(ALL.map((tone) => passes(tone)[1].color.getHexString())).size).toBe(ALL.length);
  });
});
