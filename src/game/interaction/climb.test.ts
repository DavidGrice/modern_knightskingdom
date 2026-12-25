// Where a ladder gets one: up onto the highest floor within its reach, whatever that is the top of.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILDABLE_BY_ID, heightOf, sizeFor } from '../data/buildables';
import { frameOf } from '../playerPhysics/body';
import { floorUnder } from '../playerPhysics/floor';
import { roomFor } from '../solidGeometry';
import { solidsIn } from '../solids';
import { useGameStore } from '../store/gameStore';
import type { PlacedBuilding } from '../types';
import { climbTargetFor } from './climb';

const LADDER = 'oc6096-5';
// (what is a ladder, the rig lab says, at run time)
vi.mock('../data/labCapabilities', async (original) => ({ ...(await original<object>()), labIsLadder: (id: string) => id === LADDER }));

const game = () => useGameStore.getState();
const piece = (id: string, type: string, x: number, z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type, x, z, rot: 0, built: 1, ...over });
/** `many` ladders one on the other at (x, z) beside what stands there, and where they get one */
function climb(x: number, z: number, many: number, ...there: PlacedBuilding[]) {
  const ladders = Array.from({ length: many }, (_, i) => piece(`l${i}`, LADDER, x, z, { y: i * heightOf(LADDER) }));
  useGameStore.setState({ buildings: [...ladders, ...there] });
  const told: { tooHigh?: boolean } = {};
  return { to: climbTargetFor(game(), ladders[0], told), tooHigh: !!told.tooHigh };
}

beforeEach(() => { useGameStore.setState({ buildings: [], nodes: [], destination: null, keep: null }); });
afterEach(() => { useGameStore.setState({ buildings: [], keep: null }); });

describe('a ladder', () => {
  it('gets one onto the walk of a wall, over its merlons, and from behind it too', () => {
    const wall = piece('w', 'stonewall', 0, 0);
    for (const z of [-2, 3.2]) {
      const { to, tooHigh } = climb(0, z, 1, wall);
      expect(to, `${z}`).toMatchObject({ y: expect.closeTo(3.84), what: BUILDABLE_BY_ID.stonewall.name });
      expect(to!.z, 'behind its parapet').toBeGreaterThan(0.2);
      expect(tooHigh, 'the tips of the merlons are over it').toBe(true);
    }
  });

  it('sets them down where there is room for them and the floor bears them', () => {
    for (const [type, many] of [['stonewall', 1], ['mc003', 1], ['mc001', 1], ['mc005', 1], ['gate', 2], ['oc6098b3', 2]] as const) {
      const [w, d] = sizeFor(type, 0);
      for (const [x, z] of [[0, -d / 2 - 1.2], [0, d / 2 + 1.2], [w / 2 + 1.2, 0]]) {
        const { to } = climb(x, z, many, piece('w', type, 0, 0));
        expect(to, `${type} from ${x}, ${z}`).not.toBeNull();
        const { r, tall, step } = frameOf(false);
        expect(roomFor(solidsIn(null), [], to!.x, to!.z, { r, low: to!.y + step, high: to!.y + tall }), type).toBe(true);
        // (or a step higher, where there is one)
        const up = floorUnder(game(), to!.x, to!.z, to!.y, false).y - to!.y;
        expect(up > -1e-6 && up < step, `${type}: ${up}`).toBe(true);
      }
    }
  });

  it('on top of another gets one higher, and never less high', () => {
    // a gate's top is 5.28 m up
    const gate = piece('g', 'gate', 0, 0);
    expect(climb(0, -2.4, 1, gate)).toEqual({ to: null, tooHigh: true });
    expect(climb(0, -2.4, 2, gate).to).toMatchObject({ y: expect.closeTo(5.28), what: BUILDABLE_BY_ID.gate.name });
    // over the floor of this one there is a roof which nobody could stand on, and which two of them come up to
    const heights = [1, 2, 3].map((many) => climb(0, 3, many, piece('t', 'oc6094-1', 0, 0)).to?.y);
    expect(heights).toEqual([4.32, 4.32, 4.32].map((y) => expect.closeTo(y)));
  });

  it('gets nobody through a wall onto the floor behind it', () => {
    const floor = piece('f', 'mc001', 0, 2.8), wall = (y: number) => piece(`w${y}`, 'stonewall', 0, 0, { y });
    expect(climb(0, -1.6, 1, floor).to?.what).toBe(BUILDABLE_BY_ID.mc001.name);
    // (one on the other, twice as high as it)
    expect(climb(0, -1.6, 1, floor, wall(0), wall(3.84)).to).toBeNull();
  });

  it('gets nowhere in the open, nor onto itself, nor onto what is no higher than a step or two; and says so', () => {
    const nowhere = { to: null, tooHigh: false };
    expect(climb(0, 0, 1)).toEqual(nowhere);
    expect(climb(0, 0, 3)).toEqual(nowhere);
    expect(climb(0, -1.2, 1, piece('b', 'barrel', 0, 0))).toEqual(nowhere);
    // nobody stands on a door, however high it is: another ladder would not help
    expect(climb(0, -1.2, 1, piece('d', 'door', 0, 0))).toEqual(nowhere);
  });

  it("leans on what stands in its own world, on the keep's walls as on any other, and not on a wall that is still being built", () => {
    const wall = (over: Partial<PlacedBuilding>) => piece('w', 'stonewall', 0, 0, over);
    expect(climb(0, -2, 1, wall({ world: 'template-08' })).to).toBeNull();
    expect(climb(0, -2, 1, wall({ built: 0.5 })).to).toBeNull();
    useGameStore.setState({ keep: { x: 0, z: 0, parts: { s: 'wall_crenel' }, built: { s: 1 } } });
    expect(climb(0, 9.6, 1).to).toMatchObject({ y: expect.closeTo(3.84), what: 'wall walk' });
  });
});
