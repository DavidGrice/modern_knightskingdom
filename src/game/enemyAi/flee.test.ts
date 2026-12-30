// A beaten foe who is no raider at home: he runs from the player until he is gone, by the way there is, and one who has
// nowhere to run fights on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { mulberry32 } from '@/lib/rng';
import { EDGE, FACE } from '../brickwork/arena';
import { ARENA_ORIGIN } from '../data/worlds';
import { DT, foe, piece, ring, stood } from '@/testing/foe';
import { plate } from '@/testing/ground';
import { useEnemyStore } from '../combat';
import { mountGround, unmountGround } from '../ground';
import { getNavGrid } from '../navgrid';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import type { CharacterConfig } from '../types';
import { newRouteFrame } from './movement';

const HERO: CharacterConfig = { name: 'Beaten', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const X = 40, Z = -40, WORLD = 'template-01';
const was = { x: playerState.x, y: playerState.y, z: playerState.z };

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(5));
  useGameStore.getState().newGame(HERO);
  useEnemyStore.getState().clear();
  useGameStore.setState({ nodes: [], notify: () => {}, destination: WORLD });
  mountGround(WORLD, plate(X, 0, Z, 90));
  Object.assign(playerState, { x: X + 1, y: 0, z: Z + 1 });
});
afterEach(() => {
  vi.restoreAllMocks();
  newRouteFrame(Infinity);
  unmountGround();
  Object.assign(playerState, was);
});

const fromPlayer = ({ x, z }: { x: number; z: number }) => Math.hypot(x - playerState.x, z - playerState.z);
/** a ring of pieces about the player in the world they are in, its gate open or shut */
function walledIn(type: string, isOpen: boolean): void {
  stood(ring(type, X, Z, 12, { gate: true, world: WORLD }), { gate: isOpen });
  const grid = getNavGrid(WORLD);
  grid.recentre(X, Z);
  grid.rebuild();
}
/** one who loses heart beside the player, so far round them */
const beaten = (part: number, over: Parameters<typeof foe>[2] = {}) => (
  foe(playerState.x + Math.cos(part * 2 * Math.PI) * 1.8, playerState.z + Math.sin(part * 2 * Math.PI) * 1.8, { world: WORLD, hp: 1, ...over })
);

describe('a beaten foe', () => {
  it('runs straight from the player over open ground, until he is gone', () => {
    stood([]);
    const him = beaten(0.3);
    let last = fromPlayer(him.mob);
    const gone = him.until(30, () => {
      const now = fromPlayer(him.mob), isFarther = now > last;
      last = now;
      return !isFarther;
    });
    expect([him.mob.fleeing, last > 43, gone < 20]).toEqual([true, true, true]);
  });

  it('runs out by the open gate, wherever in the ring he is, and through no wall', () => {
    for (const type of ['palisade', 'mc001', 'fence']) {
      walledIn(type, true);
      for (const part of [0, 0.2, 0.4, 0.6, 0.8]) {
        const him = beaten(part);
        const isOut = () => Math.max(Math.abs(him.mob.x - X), Math.abs(him.mob.z - Z)) > 12;
        // the gate is in the middle of the south side
        expect([type, part, him.until(30, isOut) < 30, him.mob.z > Z + 11, Math.abs(him.mob.x - X) < 4]).toEqual([type, part, true, true, true]);
        expect([type, part, him.until(40, () => !him.mob.fleeing) < 40, him.mob.fleeing, fromPlayer(him.mob) > 43]).toEqual([type, part, true, true, true]);
      }
    }
  });

  it('who is shut in with the player turns and fights on to the end', () => {
    walledIn('palisade', false);
    const him = beaten(0.1);
    expect(him.until(20, () => !!him.mob.cornered) < 20).toBe(true);
    expect(him.until(20, () => him.mob.state === 'attack' && fromPlayer(him.mob) < 2.4) < 20).toBe(true);
    him.data.hp = 0.5;
    him.frames(10 / DT);
    expect([him.mob.fleeing, him.mob.state]).toEqual([false, 'attack']);
  });

  it('and so does one in the arena, through whose wall nobody gets', () => {
    const { x, z } = ARENA_ORIGIN, far = (at: { x: number; z: number }) => Math.hypot(at.x - x, at.z - z);
    useGameStore.setState({ destination: 'arena' });
    mountGround('arena', plate(x, 0, z, 90));
    stood([]);
    for (const [dx, dz] of [[0, 1], [0.6, -0.8], [-1, 0], [0.97, 0.243]]) { // the gate, and the wall round it
      Object.assign(playerState, { x: x + dx * (EDGE - 3), z: z + dz * (EDGE - 3) });
      const him = foe(x + dx * (EDGE - 1), z + dz * (EDGE - 1), { world: 'arena', hp: 1 });
      let most = 0;
      const turned = him.until(30, () => { most = Math.max(most, far(him.mob)); return !!him.mob.cornered; });
      expect([dx, dz, turned < 30, most < FACE]).toEqual([dx, dz, true, true]);
    }
  });

  it('and so does one who gets no farther where no way is known of', () => {
    walledIn('palisade', true);
    // (another world, of which there is no grid as long as nobody has been there)
    const world = 'template-02';
    stood(ring('palisade', X, Z, 12, { gate: true, world }), { gate: true });
    const him = beaten(0.1, { world });
    expect(him.until(30, () => !!him.mob.cornered) < 30).toBe(true);
  });

  it('is gone, if something stops him where the player would not notice him any more', () => {
    // (the grid of another world comes after the player only once they have gone 24 m from its middle: so far out there is
    // none, and he does not see what he runs into)
    Object.assign(playerState, { x: X, z: Z });
    stood([piece('alone', 'palisade', X + 32, Z, { rot: 1, world: WORLD })]);
    const grid = getNavGrid(WORLD);
    for (const x of [1e4, X - 23, X]) grid.recentre(x, Z);
    grid.rebuild();
    const him = beaten(0), gone = him.until(40, () => !!him.mob.cornered);
    expect([gone < 40, him.mob.cornered, him.mob.fleeing, fromPlayer(him.mob) < 32]).toEqual([true, undefined, true, true]);
  });

  it('gets away for all that if he is Cedric, who is not to fall before his last stand', () => {
    walledIn('palisade', false);
    const him = beaten(0.1, { kind: 'cedric', hp: 5, maxHp: 45 });
    const gone = him.until(20, () => !!him.mob.cornered);
    expect([gone < 20, him.mob.cornered, him.mob.fleeing]).toEqual([true, undefined, true]);
  });

  it('thinks nothing of what held him up before', () => {
    stood([]);
    const him = beaten(0.3);
    him.data.hp = 8;
    him.frame.path.current.held = { now: 9, here: 9, met: 9, x: him.mob.x, z: him.mob.z };
    him.data.hp = 1;
    him.frames(2);
    expect([him.mob.fleeing, him.mob.cornered, him.frame.path.current.out]).toEqual([true, undefined, undefined]);
  });
});
