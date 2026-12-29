import { beforeEach, describe, expect, it } from 'vitest';
import { sizeFor, standsAt } from './data/buildables';
import { shapeOf } from './data/shapes';
import { yawTo } from './facing';
import { playerState } from './playerState';
import { horses, mountHorse, registerHorse, resetRiding, stabledHorses } from './riding';
import { frameOf } from './playerPhysics/body';
import { roomFor, solidAt, type Solid } from './solidGeometry';
import { broughtTo, goToStall, ledOut, reachesStall, stallOf, type Stall } from './stalls';
import { runSessionResetHooks } from './store/sessionHooks';
import { ownToWorld, worldToOwn, wrapAngle } from '@/lib/math';
import { NOSE, TAIL } from '@/lib/horses';
import { UNIT } from '@/lib/scale';
import type { PlacedBuilding } from './types';

const stable = (id: string, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type: 'stable', x: 20, z: -8, rot: 1, ...over });
const turnOf = (b: PlacedBuilding) => b.yaw ?? b.rot * Math.PI / 2;
/** what is solid of a piece */
const solidOf = (b: PlacedBuilding): Solid => solidAt(shapeOf(b.type, false, b.scale), standsAt(b));
/** the horse's stall in a homestead that has these */
const stallIn = (id: string, buildings: PlacedBuilding[], movingBuilding: PlacedBuilding | null = null) => stallOf(id, { buildings, movingBuilding });
/** where the stable of each stands */
const where = (buildings: PlacedBuilding[], moving?: PlacedBuilding) => ['a', 'b', 'c', 'd'].map((id) => stallIn(id, buildings, moving)?.stable.x);
/** the horse, as it stands in the meadow */
const horse = (id: string, x = -50, z = 8) => {
  delete horses[id];
  return registerHorse(id, 'l7339200', x, z);
};
/** it walks until it stands, looked at `each` step of a sixtieth of a second; how many seconds that took */
const walk = (h: ReturnType<typeof horse>, stall: Stall, each: () => void = () => {}): number => {
  let steps = 0;
  while (goToStall(h, stall, 1 / 60) > 0 && steps < 60 * 90) {
    steps++;
    each();
  }
  return steps / 60;
};
const near = ({ x, z }: { x: number; z: number }) => ({ x: expect.closeTo(x, 2), z: expect.closeTo(z, 2) });
const inIts = ({ stable: at, own }: Stall) => ownToWorld(at, own.x, own.z);

beforeEach(() => {
  resetRiding();
  runSessionResetHooks();
  stabledHorses.ids = [];
  stabledHorses.assigned = {};
  Object.assign(playerState, { x: 20, z: 0 });
});

describe('which stall a horse has', () => {
  it('is the next one free, two to a stable, in the order the horses came', () => {
    const buildings = [stable('b9'), stable('b12', { x: 60 })];
    stabledHorses.ids = ['a', 'b', 'c', 'd', 'e'];
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => stallIn(id, buildings)!);
    expect([a, b, c, d].map(({ stable: { x } }) => x)).toEqual([20, 20, 60, 60]);
    expect(a.own.x).toBeLessThan(b.own.x);
    expect([c.own, d.own]).toEqual([a.own, b.own]);
    expect(stallIn('e', buildings)).toBeNull();
    expect(stallIn('wild', buildings)).toBeNull();
  });

  it('is in the stable it was brought to, if one is free there, and that is nobody else\'s then', () => {
    const [first, second] = [stable('b9'), stable('b12', { x: 60 })];
    stabledHorses.ids = ['a'];
    broughtTo('a', second);
    expect(where([first, second])).toEqual([60, undefined, undefined, undefined]);
    stabledHorses.ids = ['a', 'b', 'c', 'd'];
    expect(where([first, second])).toEqual([60, 20, 20, 60]);
    broughtTo('b', second); // (full)
    expect(where([first, second])).toEqual([60, 20, 20, 60]);
    // ...and when that is gone, wherever there is room
    expect(where([first])).toEqual([undefined, 20, 20, undefined]);
    expect(where([first, stable('b20', { x: 90 })])).toEqual([90, 20, 20, 90]);
  });

  it('is none in a stable that is not finished, stands elsewhere, or is too small for a horse', () => {
    stabledHorses.ids = ['a'];
    expect(stallIn('a', [])).toBeNull();
    expect(stallIn('a', [stable('b1', { built: 0.6 }), stable('b2', { world: 'template-02' }), stable('b3', { scale: 0.95 })])).toBeNull();
    expect(stallIn('a', [stable('b1', { built: 0.6 }), stable('b3', { x: 60 })])!.stable.x).toBe(60);
  });

  it('is the same one after a stable has been taken up and set down again, and nobody else\'s in the meantime', () => {
    stabledHorses.ids = ['a', 'b', 'c'];
    const [first, second] = [stable('b9'), stable('b12', { x: 60 })];
    expect(where([first, second])).toEqual([20, 20, 60, undefined]);
    expect(where([second], first)).toEqual([undefined, undefined, 60, undefined]);
    expect(where([second, { ...first, x: 24 }])).toEqual([24, 24, 60, undefined]);
  });

  it('waits for one that is out with its rider, or was left somewhere', () => {
    stabledHorses.ids = ['a'];
    const h = horse('a'), buildings = [stable('b1')];
    expect(stallIn('a', buildings)).not.toBeNull();
    mountHorse('a');
    h.mounted = false; // (they got off, away from home)
    expect(stallIn('a', buildings)).toBeNull();
    resetRiding(); // (another session: it has been brought home)
    expect(stallIn('a', buildings)).not.toBeNull();
  });
});

describe('a horse that goes to its stall', () => {
  /** whether a horse has room where it stands: its legs and barrel, and its neck and head */
  // (over the straw, that it wades into) its barrel is 16 units wide and its head 8, and it is 59 units from its hooves to the tips of its ears
  const tall = 59.2 * UNIT, STRAW = 0.15;
  const hasRoom = (of: Solid[], h: { x: number; y: number; z: number; yaw: number }, y = 0) => {
    const from = y + STRAW, ahead = (far: number) => ownToWorld({ ...h, turn: h.yaw }, 0, far);
    return [-TAIL + 0.4, -0.4, 0, 0.4].every((far) => roomFor(of, [], ahead(far).x, ahead(far).z, { r: 0.35, low: from, high: from + 1.6 }))
      && [0.8, 1.2, NOSE - 0.2].every((far) => roomFor(of, [], ahead(far).x, ahead(far).z, { r: 0.17, low: from + 1, high: y + h.y + tall }));
  };

  it('stands there with room all round it, looking out, on the straw', () => {
    stabledHorses.ids = ['a', 'b'];
    for (const b of [stable('b1'), stable('b1', { rot: 0 }), stable('b1', { rot: 3, y: 1.6 }), stable('b1', { yaw: 0.7 }), stable('b1', { scale: 1.5 })]) for (const id of ['a', 'b']) {
      const h = horse(id), stall = stallIn(id, [b])!, { scale = 1, y = 0 } = b;
      Object.assign(h, { x: b.x, z: b.z }); // (it was built round it: at once)
      expect(goToStall(h, stall, 1 / 60)).toBe(0);
      expect(h.y).toBeCloseTo(0.14 * scale, 5); // (over the ground, that the stable stands on)
      expect(wrapAngle(h.yaw - turnOf(b))).toBeCloseTo(0, 5);
      expect(Math.hypot(h.x - b.x, h.z - b.z)).toBeLessThan(2 * scale);
      expect(hasRoom([solidOf(b)], { ...h, y: h.y }, y + 0.14 * (scale - 1)), `${id} ${b.rot}`).toBe(true);
      const { x, z } = h;
      for (let i = 0; i < 100; i++) expect(goToStall(h, stall, 1 / 60)).toBe(0);
      expect([h.x, h.z]).toEqual([x, z]);
    }
  });

  it('is in it at once from the far meadow, if nobody is there to see it go', () => {
    stabledHorses.ids = ['a'];
    const stall = stallIn('a', [stable('b1')])!, h = horse('a');
    expect(goToStall(h, stall, 1 / 60)).toBe(0);
    expect(h).toMatchObject(near(inIts(stall)));
    // the rider got off right here, before another stable
    Object.assign(h, { x: -28, z: 5 });
    Object.assign(playerState, { x: -27, z: 5 });
    expect(goToStall(h, stall, 1 / 60)).toBeGreaterThan(0);
    expect(Math.hypot(h.x + 28, h.z - 5)).toBeLessThan(0.1);
  });

  it('walks there from beside the stable, wherever that is: forwards, and never through a wall of it', () => {
    stabledHorses.ids = ['a', 'b'];
    const b = stable('b1'), of = [solidOf(b)];
    for (const id of ['a', 'b']) for (const [u, v] of [[0, 9], [-6, 4], [7, 0], [-5, -3], [1, -6], [4.5, -5], [3.7, 0.5], [0, -3.7], [2, 3.8]]) {
      const at = ownToWorld({ x: b.x, z: b.z, turn: turnOf(b) }, u, v), h = horse(id, at.x, at.z), stall = stallIn(id, [b])!;
      let last = { x: h.x, z: h.z }, fastest = 0;
      const took = walk(h, stall, () => {
        const say = `${id} from ${u}, ${v}: ${h.x}, ${h.z}`, dx = h.x - last.x, dz = h.z - last.z, fast = Math.hypot(dx, dz) * 60;
        expect(roomFor(of, [], h.x, h.z, { r: 0.3, low: STRAW, high: 1.6 }), say).toBe(true);
        // (ahead, or before its stall backwards, that is slower)
        const ahead = (dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw)) * 60;
        expect(fast < 0.86 || ahead > fast * 0.5, say).toBe(true);
        fastest = Math.max(fastest, fast);
        last = { x: h.x, z: h.z };
      });
      expect(took).toBeGreaterThan(6);
      expect(took).toBeLessThan(45);
      expect(fastest).toBeLessThan(1.3);
      expect({ x: h.x, z: h.z }).toEqual(near(inIts(stall)));
      expect(wrapAngle(h.yaw - stall.stable.turn)).toBeCloseTo(0, 2);
    }
  });

  it('keeps clear of the stable from nose to tail on the way round it, turns before the stall, and steps in backwards', () => {
    stabledHorses.ids = ['a', 'b'];
    const b = stable('b1'), of = [solidOf(b)];
    for (const id of ['a', 'b']) for (const [u, v] of [[0, 12], [-9, 0], [9, -9], [0, -9]]) {
      const at = ownToWorld({ x: b.x, z: b.z, turn: turnOf(b) }, u, v), h = horse(id, at.x, at.z), stall = stallIn(id, [b])!;
      h.yaw = stall.stable.turn + Math.PI;
      walk(h, stall, () => expect(hasRoom(of, h), `${id} from ${u}, ${v} at ${h.x}, ${h.z}, ${h.yaw}`).toBe(true));
    }
  });
});

describe('who wants to ride a horse that stands in its stall', () => {
  const b = stable('b1'), at = (u: number, v: number) => ownToWorld({ x: b.x, z: b.z, turn: turnOf(b) }, u, v);
  const RIDER = frameOf(true);
  const hasRoom = (of: Solid[], { x, z }: { x: number; z: number }) => roomFor(of, [], x, z, { r: RIDER.r, low: RIDER.step, high: RIDER.tall });

  it('gets to it from before the stable, or in it, and not through the walls', () => {
    stabledHorses.ids = ['a'];
    const stall = stallIn('a', [b])!;
    for (const [u, v] of [[-0.5, 3.2], [2.5, 3], [-2, 2], [-0.5, 0], [1.6, -1]]) expect(reachesStall(stall, at(u, v)), `${u}, ${v}`).toBe(true);
    for (const [u, v] of [[3.7, 0], [-3.6, 0.5], [0, -3.4], [3.5, 2]]) expect(reachesStall(stall, at(u, v)), `${u}, ${v}`).toBe(false);
  });

  it('is before the stable with it, if they stood inside: with room for a rider, and the stable behind them', () => {
    for (const u of [-0.5, 1.6]) {
      const out = ledOut([b], [solidOf(b)], at(u, 0))!;
      expect(hasRoom([solidOf(b)], out)).toBe(true);
      expect(out).toMatchObject(near(at(u < 0 ? -0.525 : 1.575, 4.66)));
      expect(Math.abs(wrapAngle(yawTo(out, b) - out.yaw))).toBeGreaterThan(Math.PI * 0.8);
    }
  });

  it('is on this side of whatever stands before it, wherever that is, and where they were if there is no room at all', () => {
    let inTheStall = 0;
    for (const type of ['palisade', 'mc006']) for (let v = 3.3; v < 6; v += 0.1) for (const u of [-0.5, 1.6]) {
      // (a row of them, and no way round it)
      const [wide, deep] = sizeFor(type, 0), row = [-1, 0, 1].map((nth): PlacedBuilding => ({ id: `w${nth}`, type, ...at(nth * wide, v + deep / 2), rot: 1 }));
      const solids = [b, ...row].map(solidOf);
      const out = ledOut([b, ...row], solids, at(u, 0));
      if (!out) inTheStall++;
      else {
        const own = worldToOwn({ x: b.x, z: b.z, turn: turnOf(b) }, out.x, out.z);
        // (they may stand under the walk of a wall)
        expect(own.v, `${type} at ${v}: ${JSON.stringify(own)}`).toBeLessThan(v + deep / 2);
        expect(hasRoom(solids, out)).toBe(true);
      }
    }
    expect(inTheStall).toBeLessThan(5);
  });

  it('stays where they are, if that is outside', () => {
    for (const [u, v] of [[-0.5, 2.6], [4, 0], [0, -4]]) expect(ledOut([b], [solidOf(b)], at(u, v))).toBeNull();
    expect(ledOut([{ ...b, built: 0.5 }], [], at(-0.5, 0))).toBeNull();
  });
});
