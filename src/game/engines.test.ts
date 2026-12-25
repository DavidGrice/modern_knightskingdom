import { afterEach, describe, expect, it } from 'vitest';
import { gameClock } from './clock';
import { BUILDABLES } from './data/buildables';
import { engineOf } from './data/engines';
import {
  bring, crewSpot, engineAt, engineAtWork, flightTo, fly, flyOn, loaded, loose, newEngine, REACH, restEngines, SHOT_R, spotAhead, swungBy,
  type EngineAtWork, type Spot,
} from './engines';
import { EAST, figureTurn, NORTH, SOUTH, WEST, yawTo } from './facing';
import { runSessionResetHooks } from './store/sessionHooks';
import type { PlacedBuilding } from './types';

const ENGINES = BUILDABLES.map(({ id }) => id).filter((id) => engineOf(id));
const DT = 1 / 60;
const HERE: Spot = { x: 100, y: 5, z: -40 };
/** `seconds` of frames, in each of them `step` */
const pass = (seconds: number, step: () => void = () => {}) => { for (let t = 0; t < seconds - DT / 2; t += DT) { gameClock.advance(DT); step(); } };
/** somebody brings `e` round to `aim` until it points there: how long that takes them */
function aimed(e: EngineAtWork, aim: Spot, pace = 2): number {
  for (let t = 0; t < 10; t += DT) {
    gameClock.advance(DT);
    if (bring(e, aim, pace, DT)) return t;
  }
  throw new Error(`${e.type} does not come round to ${JSON.stringify(aim)}`);
}
/** the spot so far off along a yaw, and so high over the foot of the engine */
const at = (yaw: number, far: number, up = 0): Spot => ({ x: HERE.x - Math.sin(yaw) * far, y: HERE.y + up, z: HERE.z - Math.cos(yaw) * far });
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
afterEach(runSessionResetHooks);

describe('what an engine is', () => {
  it('is a piece that something flies off, and nothing else on which something moves', () => {
    expect(ENGINES).toEqual(expect.arrayContaining(['cannon', 'oc6096-4', 'oc6098-3']));
    for (const type of ['quintain', 'gate', 'gatehouse', 'keep', 'oc6095-2', 'mc006', 'campfire', 'no such piece']) expect(engineOf(type), type).toBeNull();
  });
});

describe('what an engine throws', () => {
  it.each(ENGINES)('%s: comes down where it is aimed at, on whatever side that is', (type) => {
    for (const [yaw, far, up, scale] of [[NORTH, 16.8, 0.18, 1], [EAST, 9, 0, 1], [SOUTH, 22, 3, 1], [WEST, 30, -4, 1], [0.7, 16, 6, 1], [-2.5, 14, 0, 1.5]]) {
      const e = newEngine(type, HERE, NORTH, scale), aim = at(yaw, far, up);
      for (let k = 0; k < e.ways.length; k++) {
        aimed(e, aim);
        const shot = loose(e, aim);
        for (let t = shot.seconds; t > 1e-9; t -= DT) fly(shot, Math.min(t, DT));
        expect(apart(shot.pos, aim), `${yaw}`).toBeLessThan(0.16);
        pass(shot.wait);
      }
    }
  });

  it('leaves its arm where that has it, the way it goes and as fast as it goes', () => {
    for (const type of ENGINES) {
      const e = newEngine(type, HERE, NORTH), aim = at(NORTH, REACH, SHOT_R), { arm } = engineOf(type)!.throwers[0];
      aimed(e, aim);
      const shot = loose(e, aim), { x, y, z } = shot.vel;
      if (!arm) {
        expect([type, shot.wait, shot.load.swing]).toEqual([type, 0, 0]);
        continue;
      }
      // how far it has swung when it flies, and a moment earlier: as fast as an arm of that length goes round
      pass(0, () => {});
      const moment = 0.0005;
      gameClock.advance(shot.wait - moment);
      const before = swungBy(e, 0);
      gameClock.advance(moment);
      expect(swungBy(e, 0), type).toBeCloseTo(shot.load.swing, 6);
      const pace = ((swungBy(e, 0) - before) / moment) * arm.length;
      expect(Math.abs(pace / Math.hypot(x, y, z) - 1), type).toBeLessThan(0.02);
      // square to the arm, which points this far up from ahead
      const angle = arm.angle - shot.load.swing;
      expect(Math.cos(angle) * Math.hypot(x, z) + Math.sin(angle) * y, type).toBeCloseTo(0, 1);
      // from the end of it
      expect(shot.pos.y - HERE.y, type).toBeCloseTo(arm.axle.up + Math.sin(angle) * arm.length, 6);
    }
  });

  it('is a stone in a high arc, and a bolt nearly straight', () => {
    const rises = (type: string) => {
      const e = newEngine(type, HERE, NORTH), aim = at(NORTH, REACH, SHOT_R);
      aimed(e, aim);
      const { vel: { x, y, z } } = loose(e, aim);
      return [Math.atan2(y, Math.hypot(x, z)), Math.hypot(x, z)];
    };
    const [stone, bolt] = [rises('oc6096-4'), rises('oc4801')];
    expect(stone[0]).toBeGreaterThan(0.2);
    expect(bolt[0]).toBeLessThan(0.1);
    expect(bolt[1]).toBeGreaterThan(1.5 * stone[1]);
  });

  it('flies the same way in however many frames', () => {
    const [once, often] = [1, 40].map((frames) => {
      const shot = { pos: { ...HERE }, ...flightTo(HERE, at(EAST, 20, -2), { speed: 17, lift: 4.5 }) };
      for (let k = 0; k < frames; k++) fly(shot, shot.seconds / frames);
      return shot;
    });
    expect(apart(once.pos, often.pos)).toBeLessThan(1e-6);
    expect(apart(once.pos, at(EAST, 20, -2))).toBeLessThan(1e-6);
    // (over what is higher, too, than it would fly by itself)
    const over = flightTo(HERE, at(EAST, 4, 9), { speed: 17, lift: 4.5 });
    expect(over.vel.y).toBeGreaterThan(9);
  });

  it('is with its arm until that lets go, and from then on wherever the time has brought it', () => {
    const e = newEngine('oc6096-4', HERE, NORTH), aim = at(NORTH, REACH);
    aimed(e, aim);
    const shot = loose(e, aim), { x, y, z } = shot.pos;
    gameClock.advance(shot.wait - 0.01);
    flyOn(shot);
    expect([shot.flown, shot.pos]).toEqual([0, { x, y, z }]);
    // looked at rarely or often, it is where it would be
    const alone = { pos: { ...shot.pos }, vel: { ...shot.vel } };
    for (const dt of [0.03, 0.001, 0.05, 0.05, 0.02]) { gameClock.advance(dt); if (dt !== 0.001) flyOn(shot); }
    fly(alone, 0.141);
    expect([shot.flown, apart(shot.pos, alone.pos)]).toEqual([expect.closeTo(0.141, 6), expect.closeTo(0, 6)]);
    flyOn(shot); // (no time has gone by)
    expect(apart(shot.pos, alone.pos)).toBeCloseTo(0, 6);
  });
});

describe('an engine brought round', () => {
  it('turns no faster than whoever works it can, and the shorter way', () => {
    const e = newEngine('oc6096-4', HERE, 3), aim = at(-3, 16);
    // (from 3 to -3 it is only 0.28 through the south)
    expect(aimed(e, aim, 0.5)).toBeCloseTo((2 * Math.PI - 6) / 0.5, 1);
    const { yaw } = e;
    gameClock.advance(DT);
    bring(e, at(0, 16), 1, DT);
    expect(Math.abs(e.yaw - yaw)).toBeCloseTo(DT, 9);
  });

  it('of a castle that has a turret, only that turns', () => {
    for (const type of ['oc6098-3', 'oc6098b1', 'oc4801', 'oc1289']) {
      const e = newEngine(type, HERE, NORTH);
      aimed(e, at(EAST, 16));
      expect([type, e.yaw]).toEqual([type, NORTH]);
      expect(e.ways[0]).toBeLessThan(-1);
    }
    const catapult = newEngine('oc6096-4', HERE, NORTH);
    aimed(catapult, at(EAST, 16));
    expect([catapult.yaw, catapult.ways]).toEqual([expect.closeTo(EAST, 2), [0]]);
  });

  it('of two bows at its sides, that one shoots that can be turned there; the other rests', () => {
    const e = newEngine('oc6098b2', HERE, NORTH);
    aimed(e, at(WEST, 16));
    expect([e.next, e.ways[1]]).toEqual([0, 0]);
    aimed(e, at(EAST, 16));
    pass(4, () => bring(e, at(EAST, 16), 2, DT));
    expect([e.next, e.ways[0]]).toEqual([1, 0]);
    // ahead both can, and take turns
    const shots = [0, 1, 2].map(() => { aimed(e, at(NORTH, 16)); return loose(e, at(NORTH, 16)).load.nth; });
    expect(shots).toEqual([1, 0, 1]);
    // never through the castle between them: from behind it to the front they come round by their own side, though that
    // is the longer way
    const far: number[] = [];
    for (const yaw of [-2.9, -0.3, 3, 0.2, -2.9]) pass(3, () => { bring(e, at(yaw, 16), 2, DT); far.push(e.ways[0]); });
    expect(Math.min(...far)).toBeGreaterThanOrEqual(-0.35);
    expect(Math.max(...far)).toBeLessThanOrEqual(Math.PI + 0.35);
  });

  it('with an arm at one side of it is turned past its aim, so that the arm throws straight; and two bows on one turret look the same way', () => {
    // (the arm on top of the siege tower is 1.9 m from its middle line)
    const tower = newEngine('oc6096b3', HERE, NORTH), { load } = engineOf('oc6096b3')!.throwers[0], aim = at(NORTH, 12);
    expect(Math.abs(load.left)).toBeGreaterThan(1.5);
    aimed(tower, aim);
    expect(tower.yaw).toBeCloseTo(-Math.asin(load.left / 12), 2);
    const { vel } = loose(tower, aim);
    expect(Math.atan2(-vel.x, -vel.z)).toBeCloseTo(tower.yaw, 9);
    for (const type of ENGINES) {
      const { throwers } = engineOf(type)!, e = newEngine(type, HERE, NORTH);
      for (const yaw of [2, -1]) aimed(e, at(yaw, 8));
      for (const [i, a] of throwers.entries()) {
        for (const [k, b] of throwers.entries()) if (a.parts.turns === b.parts.turns) expect(e.ways[i], type).toBe(e.ways[k]);
      }
    }
  });

  it('its crossbows, which look to either side at rest, come to the front to shoot; and whoever sits between them is brought round with them, face to the target', () => {
    const e = newEngine('oc4806b2', HERE, NORTH);
    expect(e.ways.map((way) => way.toFixed(2))).toEqual(['-1.57', '1.57']);
    for (const look of [NORTH, WEST, SOUTH]) {
      pass(4, () => bring(e, at(look, 40), 2, DT));
      expect([Math.cos(e.yaw - look), Math.abs(e.ways[0]) < 0.05, Math.abs(e.ways[1]) < 0.05]).toEqual([1, true, true]);
      loose(e, at(look, 40)); // (whichever of them it is that shoots)
    }
  });

  it('nobody turns it while its arm swings', () => {
    const e = newEngine('oc6096-4', HERE, NORTH), aim = at(NORTH, REACH);
    aimed(e, aim);
    const { wait } = loose(e, aim), { yaw } = e;
    expect(wait).toBeGreaterThan(0.2);
    pass(wait - 2 * DT, () => expect(bring(e, at(EAST, 16), 2, DT)).toBe(false));
    expect(e.yaw).toBe(yaw);
    pass(4 * DT, () => bring(e, at(EAST, 16), 2, DT));
    expect(e.yaw).toBeLessThan(-0.01);
  });

  it('swings on a little, is wound back, and has its next load on it then', () => {
    const e = newEngine('oc6096-4', HERE, NORTH), aim = at(NORTH, REACH);
    expect([swungBy(e, 0), loaded(e, 0)]).toEqual([0, true]);
    aimed(e, aim);
    const { wait, load: { swing } } = loose(e, aim);
    expect(loaded(e, 0)).toBe(true);
    gameClock.advance(wait + 0.06);
    expect(loaded(e, 0)).toBe(false);
    expect(swungBy(e, 0)).toBeCloseTo(swing + 0.1, 3);
    let last = Infinity;
    pass(1.15 - wait - 0.06 - DT, () => { expect(swungBy(e, 0)).toBeLessThanOrEqual(last); last = swungBy(e, 0); });
    expect(last).toBeLessThan(0.01);
    gameClock.advance(2 * DT);
    expect([swungBy(e, 0), loaded(e, 0)]).toEqual([0, true]);
    // a bolt is gone at once
    const bow = newEngine('oc4801', HERE, NORTH);
    loose(bow);
    expect([loaded(bow, 0), loaded(bow, 1), swungBy(bow, 0)]).toEqual([false, true, 0]);
  });
});

describe('whoever works an engine', () => {
  it('sees the spot he aims at straight ahead, though he stands beside it', () => {
    const eye = { x: HERE.x + 2, z: HERE.z + 1 };
    for (const yaw of [NORTH, 1, EAST, -2.8]) {
      const spot = spotAhead(HERE, yaw, eye);
      expect(yawTo(eye, spot)).toBeCloseTo(yaw, 9);
      expect(Math.hypot(spot.x - HERE.x, spot.z - HERE.z)).toBeCloseTo(REACH, 9);
      expect(spot.y).toBe(HERE.y + SHOT_R);
    }
  });

  it('goes round with it: beside it, or with its turret; or stays on the castle it stands on', () => {
    const spots = (type: string) => [NORTH, WEST].map((yaw) => {
      const e = newEngine(type, HERE, NORTH);
      pass(2, () => bring(e, at(yaw, 16), 2, DT));
      const { x, y, z } = crewSpot(e)!;
      return [x - HERE.x, y - HERE.y, z - HERE.z].map((n) => Math.round(n * 100) / 100 + 0);
    });
    // on the ground at its right side, a little behind its middle
    expect(spots('oc6096-4')).toEqual([[1.75, 0, 0.88], [0.88, 0, -1.75]]);
    // on the deck of its turret, beside the house there; the turntable is not in the middle of the castle
    const { unit } = engineOf('oc6098-3')!, { x, y, z } = crewSpot(newEngine('oc6098-3', HERE, NORTH))!;
    expect([x - HERE.x, y - HERE.y, z - HERE.z]).toEqual([-24, 80, -12.2].map((n) => expect.closeTo(n * unit, 9)));
    const [ahead, left] = spots('oc6098-3');
    expect(ahead).not.toEqual(left);
    expect(spots('oc6098b1')[0]).toEqual(spots('oc6098b1')[1]);
    expect(crewSpot(newEngine('oc1289', HERE, NORTH))).toBeNull();
    expect(crewSpot(newEngine('oc6032b1', HERE, NORTH))!.seated).toBe(true);
  });
});

describe('a placed piece that is an engine', () => {
  const piece = (over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id: 'b901', type: 'oc6096-3', x: 10, z: 20, rot: 0, ...over });

  it('stands as its model does: its front is where that has it', () => {
    // the stone thrower throws towards its +x, and so do quarter turns of it
    for (const [rot, looks] of [[0, EAST], [1, NORTH], [2, WEST], [3, SOUTH]] as const) {
      const e = engineAt(piece({ rot }));
      expect(Math.cos(e.stands - looks), `${rot}`).toBeCloseTo(1, 9);
      expect(figureTurn(e.stands) - engineOf('oc6096-3')!.front).toBeCloseTo((rot * Math.PI) / 2, 9);
    }
    // a freeform piece has a turn, a height and a size of its own
    const e = engineAt(piece({ yaw: 0.3, y: 4, scale: 1.5 }));
    expect([e.stands - (0.3 + Math.PI / 2 - Math.PI), e.x, e.y, e.z, e.scale]).toEqual([expect.closeTo(0, 9), 10, 4, 20, 1.5]);
  });

  it('is at work from when somebody has a hand on it until it is back as it stood', () => {
    expect(engineAtWork('b901')).toBeUndefined();
    const e = engineAt(piece());
    expect(engineAt(piece())).toBe(e);
    pass(1, () => { bring(e, spotAhead(e, SOUTH), 2, DT); restEngines(DT); });
    expect(Math.abs(e.yaw - e.stands)).toBeGreaterThan(1);
    pass(0.5, () => restEngines(DT)); // nobody works it now
    expect(engineAtWork('b901')).toBe(e);
    pass(3, () => restEngines(DT));
    expect(engineAtWork('b901')).toBeUndefined();
    // and one whose arm still has to be wound back
    const again = engineAt(piece());
    expect(again).not.toBe(e);
    loose(again);
    pass(1, () => restEngines(DT));
    expect(engineAtWork('b901')).toBe(again);
    pass(0.3, () => restEngines(DT));
    expect(engineAtWork('b901')).toBeUndefined();
  });

  it('is not left as long as somebody has a hand on it every now and then, whenever in a frame that is', () => {
    const e = engineAt(piece());
    pass(0.5, () => bring(e, spotAhead(e, SOUTH), 2, DT));
    const { yaw } = e;
    for (let i = 0; i < 5; i++) { // (ten frames a second: at each of them it is looked after first)
      gameClock.advance(0.05);
      gameClock.advance(0.05);
      restEngines(0.1);
      expect(e.yaw).toBe(yaw);
      bring(e, spotAhead(e, yaw), 2, 0); // it holds it there
    }
    pass(0.3, () => restEngines(DT));
    expect(Math.abs(e.yaw - yaw)).toBeGreaterThan(0.1);
  });

  it('comes back to rest whichever way it stands and has been turned', () => {
    for (const type of ENGINES) {
      for (const over of [{ rot: 0 }, { rot: 1 }, { rot: 2 }, { rot: 3 }, { rot: 1, yaw: -2.9 }] as const) {
        const e = engineAt(piece({ type, ...over }));
        for (const yaw of [WEST, 3, -3, EAST]) pass(0.4, () => bring(e, spotAhead(e, yaw), 4, DT));
        pass(7, () => restEngines(DT));
        expect([type, over, engineAtWork('b901')]).toEqual([type, over, undefined]);
      }
    }
  });

  it('is another one when its type is, and none of an earlier session', () => {
    const e = engineAt(piece());
    expect(engineAt(piece({ type: 'oc6096-4' }))).not.toBe(e);
    runSessionResetHooks();
    expect(engineAtWork('b901')).toBeUndefined();
  });
});
