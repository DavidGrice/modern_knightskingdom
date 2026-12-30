import { describe, expect, it } from 'vitest';
import { ASIDE, HALF, meetAt, onCourse, PASS, passTakes, REACH, ridden } from './course';
import { blowBy, hitAt, landsAt, moveOn, newTilt, outcome, READY, type Hit, type Tilt } from './rules';

const SKILL = { hits: 0.8, chest: 0.3, square: 0.07 };
/** where a lance lands for each kind of hit */
const LANDS: Record<Hit, { right: number; up: number }> = { square: { right: 0, up: 0 }, chest: { right: -0.2, up: 0.1 }, shield: { right: 0.6, up: 0 }, miss: { right: -1, up: 0 } };
const ROLLS: Record<Hit, number> = { square: 0.01, chest: 0.2, shield: 0.5, miss: 0.9 };

/** rides a joust to its end, so many frames a second: every pass the two hit each other so */
function ride(passes: [mine: Hit, his: Hit][], fps: number, shielded = false) {
  const tilt = newTilt([9, 9], SKILL, 1), met: string[] = [], shares: number[] = [];
  let seconds = 0;
  for (let i = 0; i < 200 * fps; i++) {
    const [mine, his] = passes[Math.min(passes.length, tilt.pass) - 1];
    const signal = moveOn(tilt, 1 / fps, { lance: (share) => { shares.push(share); return LANDS[mine]; }, shielded, roll: () => ROLLS[his] });
    seconds += 1 / fps;
    if (signal === 'met') met.push(`${tilt.pass} ${tilt.from} ${tilt.met!.mine} ${tilt.met!.his}`);
    if (signal === 'over') break;
  }
  return { tilt, met, seconds, shares };
}

describe('the course', () => {
  it('goes down one side of the rail, round its end and up the other, without a leap, the rail always at the left hand', () => {
    for (const end of ['north', 'south'] as const) {
      let last = onCourse(end, 0);
      for (let far = 0.05; far < PASS + 1; far += 0.05) {
        const at = onCourse(end, far), ahead = { x: -Math.sin(at.yaw), z: -Math.cos(at.yaw) };
        expect(Math.hypot(at.x - last.x, at.z - last.z)).toBeLessThan(0.0501);
        // (its left is a quarter turn round from where it looks: there the middle line is)
        if (Math.abs(at.z) < HALF) expect(at.x * ahead.z).toBeCloseTo(-ASIDE, 5);
        if (far < PASS - 0.05) expect((at.x - last.x) * ahead.x + (at.z - last.z) * ahead.z).toBeGreaterThan(0.049);
        last = at;
      }
    }
  });

  it('ends for each where the other set out, looking back up it', () => {
    for (const [end, other] of [['north', 'south'], ['south', 'north']] as const) {
      const there = onCourse(end, PASS), sets = onCourse(other, 0);
      expect([there.x, there.z, Math.cos(there.yaw - sets.yaw)]).toEqual([expect.closeTo(sets.x, 6), expect.closeTo(sets.z, 6), expect.closeTo(1, 6)]);
    }
  });

  it('is ridden without a jolt, at a gallop where the two meet, and is all behind one in the time it takes', () => {
    for (const top of [7, 9, 10.5]) {
      let far = 0;
      for (let t = 1 / 60; t < passTakes(top); t += 1 / 60) {
        const now = ridden(t, top);
        expect(now - far).toBeGreaterThan(0);
        expect((now - far) * 60).toBeLessThanOrEqual(top + 1e-6);
        far = now;
      }
      expect([ridden(passTakes(top), top), ridden(1e3, top), ridden(0, top), ridden(-1, top)]).toEqual([expect.closeTo(PASS, 6), PASS, 0, 0]);
      const meets = meetAt(top, 9);
      expect(2 * HALF - ridden(meets, top) - ridden(meets, 9)).toBeCloseTo(REACH, 5);
      expect((ridden(meets, top) - ridden(meets - 0.01, top)) * 100).toBeGreaterThan(top - 0.2);
    }
  });
});

describe('a blow', () => {
  it('lands where the lance points', () => {
    const eye = { x: 5, y: 2.7, z: 5 }, chest = { x: 7, y: 2.1, z: 2 };
    const yaw = Math.atan2(eye.x - chest.x, eye.z - chest.z), flat = Math.hypot(2, 3), pitch = Math.atan2(-0.6, flat), far = Math.hypot(flat, 0.6);
    const at = (dyaw: number, dpitch: number) => landsAt(eye, { yaw: yaw + dyaw, pitch: pitch + dpitch }, chest);
    expect(at(0, 0)).toEqual({ right: expect.closeTo(0, 6), up: expect.closeTo(0, 6) });
    // (a yaw grows to the left, and a pitch upward)
    expect(at(-0.1, 0).right).toBeCloseTo(0.1 * flat, 1);
    expect(at(0.1, 0).right).toBeCloseTo(-0.1 * flat, 1);
    expect(at(0, 0.1)).toEqual({ right: expect.closeTo(0, 6), up: expect.closeTo(Math.tan(0.1) * far, 6) });
    expect(hitAt(at(Math.PI, 0))).toBe('miss');
  });

  it('counts by where it lands: squarely, on the chest, on the shield to the right of that, or nowhere', () => {
    expect(Object.fromEntries(Object.entries(LANDS).map(([hit, at]) => [hit, hitAt(at)]))).toEqual({ square: 'square', chest: 'chest', shield: 'shield', miss: 'miss' });
    expect([hitAt({ right: -0.6, up: 0 }), hitAt({ right: 0, up: 0.6 }), hitAt({ right: 1.2, up: 0 }), hitAt({ right: 0.55, up: -0.8 })]).toEqual(Array(4).fill('miss'));
  });

  it('of his goes by the dice, and a shield that is up makes it one worse: nobody falls behind it', () => {
    const share = (shielded: boolean) => {
      const many: Record<Hit, number> = { miss: 0, shield: 0, chest: 0, square: 0 };
      for (let i = 0; i < 1000; i++) many[blowBy(SKILL, (i + 0.5) / 1000, shielded)]++;
      return many;
    };
    expect(share(false)).toEqual({ miss: 200, shield: 500, chest: 230, square: 70 });
    expect(share(true)).toEqual({ miss: 200, shield: 730, chest: 70, square: 0 });
  });
});

describe('a joust', () => {
  it('is three passes, from one end and from the other, and goes the same way however many frames a second there are', () => {
    const [slow, fast] = [30, 144].map((fps) => ride([['chest', 'shield'], ['miss', 'chest'], ['shield', 'miss']], fps));
    for (const { tilt, met, seconds } of [slow, fast]) {
      expect(met).toEqual(['1 north chest shield', '2 south miss chest', '3 north shield miss']);
      expect([tilt.points, outcome(tilt)]).toEqual([{ mine: 3, his: 3 }, 'even']);
      expect(seconds).toBeCloseTo(3 * (READY + passTakes(9)), 0);
    }
  });

  it('asks for the lance in the very moment the two meet, within the frame in which that is', () => {
    for (const fps of [10, 30, 144]) {
      const { shares } = ride([['chest', 'miss']], fps), into = ((READY + meetAt(9, 9)) * fps) % 1;
      expect(shares).toHaveLength(3);
      // (the seconds of the first frame of the ride that belong to it are kept)
      expect(shares[0]).toBeCloseTo(into, 1);
    }
  });

  it('is over as soon as one of the two falls, and won by whoever is still in the saddle', () => {
    const he = ride([['shield', 'chest'], ['square', 'chest']], 60), me = ride([['chest', 'miss'], ['chest', 'square']], 60), both = ride([['square', 'square']], 60);
    expect([he, me, both].map(({ met, tilt }) => [met.length, outcome(tilt)])).toEqual([[2, 'won'], [2, 'lost'], [1, 'even']]);
    expect([he, me, both].map(({ tilt }) => tilt.points)).toEqual([{ mine: 3, his: 4 }, { mine: 4, his: 2 }, { mine: 2, his: 2 }]);
  });

  it('goes to whoever has more points when both sit in the saddle at its end', () => {
    expect(outcome(ride([['chest', 'shield']], 60).tilt)).toBe('won');
    expect(outcome(ride([['miss', 'shield']], 60).tilt)).toBe('lost');
    const over: Tilt = ride([['chest', 'shield']], 60).tilt, at = over.at;
    expect([moveOn(over, 1, { lance: () => LANDS.miss, shielded: false, roll: () => 0 }), over.at]).toEqual([null, at]);
  });
});
