// Foes at home who lost their way: a raider who sees nobody, a skeleton before a wall with its gate on the far side, a thief
// whom water keeps from getting away, and one between whom and the stores a pen happens to stand.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { mulberry32 } from '@/lib/rng';
import { foe, piece, ring, stood } from '@/testing/foe';
import { useEnemyStore } from '../combat';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import type { CharacterConfig, ResourceNodeState } from '../types';
import { setWaterworks } from '../waterworks';
import { newRouteFrame } from './movement';
import { siegeWay } from './targeting';

const HERO: CharacterConfig = { name: 'Lost', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const was = { x: playerState.x, y: playerState.y, z: playerState.z };
const game = () => useGameStore.getState();
let notes: string[] = [];
const dice = (n: number) => vi.spyOn(Math, 'random').mockImplementation(mulberry32(n));
const SEEDS = Number(process.env.SEEDS ?? 3);
const seeds = Array.from({ length: SEEDS }, (_, i) => i + 1);

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  notes = [];
  game().newGame(HERO);
  useEnemyStore.getState().clear();
  useGameStore.setState({ nodes: [], notify: (text) => { notes.push(text); }, destination: null });
});
afterEach(() => {
  vi.restoreAllMocks();
  newRouteFrame(Infinity);
  setWaterworks([]);
  Object.assign(playerState, was);
});
const from = ({ x, z }: { x: number; z: number }, to: { x: number; z: number }) => Math.hypot(x - to.x, z - to.z);

describe('a raider at home who sees nobody', () => {
  it('goes to look for the player wherever they are about the homestead', () => {
    for (const n of seeds) {
      dice(n);
      stood([]);
      Object.assign(playerState, { x: 28, y: 0, z: 30 });
      const him = foe(-15, -16, { raid: true });
      expect(him.until(40, () => him.mob.state === 'attack'), `${n}`).toBeLessThan(40);
    }
  });

  it('and comes to the middle of it, and stays about there, while they are far off or away', () => {
    for (const n of seeds) {
      dice(n);
      stood([]);
      Object.assign(playerState, { x: 150, y: 0, z: -150 });
      const him = foe(-22, 5, { raid: true });
      expect(him.until(20, () => from(him.mob, { x: 0, z: 0 }) < 8), `${n}`).toBeLessThan(20);
      let far = 0;
      him.until(60, () => { far = Math.max(far, from(him.mob, { x: 0, z: 0 })); return false; });
      expect(far, `${n}`).toBeLessThan(9);
    }
  });

  it('a skeleton does neither: it ambles about', () => {
    dice(1);
    stood([]);
    Object.assign(playerState, { x: 28, y: 0, z: 30 });
    const it_ = foe(-15, -16, { kind: 'skeleton' });
    it_.frames(64);
    expect(it_.mob.state).toBe('wander');
  });
});

describe('a raider after the player in a stall of the stable', () => {
  it('goes round to its open front, and breaks nothing', () => {
    for (const n of seeds) {
      for (const [x, z, rot] of [[1.5, -1, 0], [1.5, -0.5, 0], [-0.5, -1, 0], [-1, -1.5, 1], [-0.5, -1.5, 1]] as const) {
        dice(n);
        stood([piece('stable', 'stable', 0, 20, { rot })]);
        const you = { x, z: 20 + z };
        Object.assign(playerState, { ...you, y: 0 });
        const him = foe(14 * Math.cos(n), 20 + 14 * Math.sin(n), { raid: true }), label = `${n}: ${x}, ${z}`;
        let hasStruckAtIt = false;
        expect(him.until(40, () => {
          hasStruckAtIt ||= !!him.frame.path.current.siege || !!him.frame.path.current.batters;
          return him.mob.state === 'attack';
        }), label).toBeLessThan(40);
        expect([hasStruckAtIt, from(him.mob, you) < 2.2], label).toEqual([false, true]);
      }
    }
  });
});

/** a rock 1.1 m from its middle to its edge */
const rock = (id: string, x: number, z: number): ResourceNodeState => ({ id, kind: 'rock', x, z, scale: 1, yaw: 0, hitsLeft: 9, respawnAt: null });

describe('a foe among rocks', () => {
  it('goes round some that touch one another, and is not caught in between', () => {
    for (const n of seeds) {
      dice(n);
      // a bay of them, open towards him, between him and the player
      const rocks = [[-4, 17], [-4, 19], [-3.5, 21], [-1.8, 22], [0, 22.3], [1.8, 22], [3.5, 21], [4, 19], [4, 17]].map(([x, z], i) => rock(`r${i}`, x, z));
      stood([]);
      useGameStore.setState({ nodes: rocks });
      Object.assign(playerState, { x: 0, y: 0, z: 30 });
      const him = foe(-3 + 6 * Math.random(), 8, { raid: true });
      expect(him.until(30, () => him.mob.state === 'attack'), `${n}`).toBeLessThan(30);
    }
  });

  it('nor between one and a wall or a table that it stands close to', () => {
    for (const n of seeds) {
      for (const [type, off] of [['palisade', 1.7], ['palisade', 2], ['long_table', 1.9], ['long_table', 2.2]] as const) {
        dice(n);
        stood([piece('b', type, 0, 20, { rot: 1 })]);
        useGameStore.setState({ nodes: [rock('r', off, 20), rock('r2', off + 2, 20)] });
        Object.assign(playerState, { x: 1.2, y: 0, z: 30 });
        const him = foe(-1 + 4 * Math.random(), 8, { raid: true });
        expect(him.until(30, () => him.mob.state === 'attack'), `${type}, ${n}`).toBeLessThan(30);
      }
    }
  });
});

describe('a skeleton whose way in is a long one', () => {
  it('walks round to the open gate, from the far side of the wall', () => {
    for (const n of seeds) {
      dice(n);
      stood(ring('palisade', 0, 0, 40, { gate: true }), { gate: true });
      Object.assign(playerState, { x: 0, y: 0, z: -30 });
      const it_ = foe(2, -52, { kind: 'skeleton' }, { alertT: 1e9 });
      expect(it_.until(150, () => it_.mob.state === 'attack'), `${n}`).toBeLessThan(150);
    }
  });
});

describe('a thief whom the water the player has dug keeps from getting away', () => {
  /** water all round (x, z), so far out */
  const moat = (x: number, z: number, h: number) => setWaterworks([
    { id: 'n', x, z: z - h, halfX: h + 3, halfZ: 3, paid: 0 }, { id: 's', x, z: z + h, halfX: h + 3, halfZ: 3, paid: 0 },
    { id: 'w', x: x - h, z, halfX: 3, halfZ: h + 3, paid: 0 }, { id: 'e', x: x + h, z, halfX: 3, halfZ: h + 3, paid: 0 },
  ]);
  it('turns and fights on, with the goods on his back, and is told of', () => {
    for (const n of seeds) {
      dice(n);
      moat(30, 0, 12);
      stood([piece('store', 'stockpile', 30, 0)]);
      Object.assign(playerState, { x: 32, y: 0, z: 6 });
      const him = foe(27, 4, { raid: true, thief: true, carried: { wood: 6 } }, { fleeing: true });
      expect(him.until(30, () => !!him.mob.cornered), `${n}`).toBeLessThan(30);
      expect(him.until(20, () => him.mob.state === 'attack'), `${n}`).toBeLessThan(20);
      him.data.hp = 1;
      him.frames(200);
      expect([him.mob.fleeing, him.data.carried, him.data.thief]).toEqual([false, { wood: 6 }, true]);
      expect(notes.filter((text) => text.includes('cannot get away'))).toHaveLength(n);
    }
  });
  it('Cedric gets away all the same, and whoever has a way runs by it', () => {
    dice(1);
    moat(30, 0, 12);
    stood([]);
    Object.assign(playerState, { x: 32, y: 0, z: 6 });
    const cedric = foe(27, 4, { raid: true, kind: 'cedric', hp: 5, maxHp: 45 }, { fleeing: true });
    expect([cedric.until(40, () => !!cedric.mob.cornered) < 40, cedric.mob.cornered]).toEqual([true, undefined]);
    setWaterworks([]);
    stood([]);
    const him = foe(27, 4, { raid: true, thief: true, carried: { wood: 6 } }, { fleeing: true });
    him.until(20, () => false);
    expect([him.mob.fleeing, him.mob.cornered]).toEqual([true, undefined]);
  });
});

describe('a thief who has no way to the stores', () => {
  it('leaves alone a pen that stands between him and them, and breaks what does keep him from them', () => {
    const pen = ring('fence', 0, 10, 4), wall = ring('palisade', 0, -20, 12);
    stood([piece('store', 'stockpile', 0, -20), ...pen, ...wall]);
    const at = siegeWay(game(), 0, 30, 0, -20)!.at(-1)!;
    expect([at.z > -8, at.z < -6]).toEqual([true, true]);
    // the wall is of a sort that is no wall to the raiders, like the pen
    stood([piece('store', 'stockpile', 0, -20), ...pen, ...ring('fence', 0, -20, 12)]);
    expect(siegeWay(game(), 0, 30, 0, -20)!.at(-1)!.z).toBeLessThan(-6);
    // and a store that only water keeps him from: he breaks nothing for it, the pen's palisades least of all
    setWaterworks([{ id: 'n', x: 0, z: -32, halfX: 15, halfZ: 3, paid: 0 }, { id: 's', x: 0, z: -8, halfX: 15, halfZ: 3, paid: 0 },
      { id: 'w', x: -12, z: -20, halfX: 3, halfZ: 15, paid: 0 }, { id: 'e', x: 12, z: -20, halfX: 3, halfZ: 15, paid: 0 }]);
    stood([piece('store', 'stockpile', 0, -20), ...ring('palisade', 0, 10, 4)]);
    expect(siegeWay(game(), 0, 30, 0, -20)).toBeNull();
  });

  it('gets through the fewest walls that he can: with one ring in another, the outer first, and the inner next', () => {
    stood([...ring('palisade', 0, -20, 20), ...ring('palisade', 0, -20, 8), piece('store', 'stockpile', 0, -20)]);
    expect(siegeWay(game(), 0, 30, 0, -20)!.at(-1)!.z).toBeGreaterThan(0);
    expect(siegeWay(game(), 0, -6, 0, -20)!.at(-1)!.z).toBeCloseTo(-12 + 0.8, 0);
  });
});
