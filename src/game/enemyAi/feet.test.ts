// A foe's feet, frame by frame (stepEnemy): on what is under him, and stopped by what is solid whatever it is that moves him,
// a step of his own, the blow that throws him back or the shove of his pack; at home and in the other worlds.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { foe, piece, stood } from '@/testing/foe';
import { plate } from '@/testing/ground';
import { knockDown } from '../combat/knockdown';
import { layHomeGround, mountGround, unmountGround } from '../ground';
import { rebuildNav } from '../navgrid';
import { playerState } from '../playerState';
import { roomFor } from '../solidGeometry';
import { solidsIn } from '../solids';
import { useGameStore } from '../store/gameStore';
import type { CharacterConfig } from '../types';

const HERO: CharacterConfig = { name: 'Feet', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const SLAB = 'gen_50_l420400', LOW = 0.42;
const was = { x: playerState.x, y: playerState.y, z: playerState.z };

/** whether he stands clear of all that is solid */
const clear = ({ x, z }: { x: number; z: number }, world: string | null = null) => roomFor(solidsIn(world), [], x, z, { r: 0.48, low: 0.6, high: 1.7 });

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  vi.spyOn(Math, 'random').mockImplementation(() => 0.5);
  game().newGame(HERO);
  useGameStore.setState({ nodes: [], buildings: [], notify: () => {} });
  Object.assign(playerState, { x: 20, y: 0, z: 30 });
});
afterEach(() => {
  vi.restoreAllMocks();
  layHomeGround(null);
  unmountGround();
  Object.assign(playerState, was);
});

describe("a foe's feet", () => {
  it('go up on a slab in his way and down behind it, and not through it', () => {
    stood([piece('slab', SLAB, 20, 24)]);
    const him = foe(20, 18), heights = him.frames(120);
    expect([heights[0], Math.max(...heights), heights.at(-1)]).toEqual([0, expect.closeTo(LOW, 6), 0]);
    expect(him.mob.z).toBeGreaterThan(27);
  });

  it('are on the land of the world he is in, and on what stands there', () => {
    useGameStore.setState({ destination: 'template-01' });
    mountGround('template-01', plate(20, 4, 24, 30));
    stood([piece('home', 'palisade', 20, 24), piece('there', SLAB, 20, 24, { world: 'template-01', y: 4 })]);
    Object.assign(playerState, { y: 4 });
    const heights = foe(20, 18, { world: 'template-01' }).frames(120);
    expect([heights[0], Math.max(...heights), heights.at(-1)]).toEqual([4, expect.closeTo(4 + LOW, 6), 4]);
  });

  it('do not take him through whatever stands about, a wall or a cart or a shed: he is stopped at it, or goes round it', () => {
    for (const type of ['palisade', 'tower', 'workbench', 'barrel', 'wall']) {
      stood([piece('p', type, 20, 24)]);
      const him = foe(20.1, 18);
      for (let f = 0; f < 150; f++) {
        him.frames(1);
        expect([type, him.mob.z.toFixed(2), clear(him.mob)]).toEqual([type, him.mob.z.toFixed(2), true]);
      }
      expect([type, him.mob.z > 27]).toEqual([type, true]);
    }
  });

  it('stay on his side of a wall when a blow throws him at it, on foot or off his feet', () => {
    stood([...[-4, 0, 4].map((x) => piece(`w${x}`, 'palisade', 20 + x, 24))]);
    for (const falls of [false, true]) {
      Object.assign(playerState, { x: 20, z: 20 });
      const him = foe(20, 23.2);
      him.frames(2);
      expect(him.mob.z).toBeLessThan(24);
      // (as far as a finisher sends him, and then some)
      him.mob.z += 2.4;
      if (falls) knockDown(him.data, 20, 20);
      him.frames(1);
      expect([falls, him.mob.z < 24, clear(him.mob)]).toEqual([falls, true, true]);
    }
  });

  it('stand still while he is up against something, and do not walk on the spot', () => {
    // shut in on all sides, he wanders into a wall
    Object.assign(playerState, { x: 150, z: -150 });
    stood([...[-4, 0, 4].map((x) => piece(`w${x}`, 'palisade', 20 + x, 24))]);
    const him = foe(20, 23.1, {}, { state: 'wander', yaw: Math.PI, wanderT: 9 });
    him.frames(8);
    const { z } = him.mob;
    him.frames(20);
    expect(him.clips.at(-1)).toBe('anim_r_restpose');
    expect(him.mob.z).toBeCloseTo(z, 1);
    // and before long he thinks of another way
    vi.mocked(Math.random).mockReturnValue(0);
    him.frames(60);
    expect(him.mob.z).toBeLessThan(z - 0.5);
  });

  it('keep to the top of the wall he has climbed, whatever shoves him there', () => {
    game().foundKeep(0, 0, 0);
    useGameStore.setState({ keep: { ...game().keep!, parts: { e: 'wall_crenel' }, built: { e: 1 } } });
    rebuildNav();
    const him = foe(6.4, 0, {}, { elevated: true, postY: 3.84, ladderSocketId: 'e', state: 'wander' });
    him.frames(1);
    for (const [dx, dz] of [[-3, 0], [3, 0], [0, 0.6]]) {
      him.mob.x += dx;
      him.mob.z += dz;
      const [y] = him.frames(1);
      expect(y).toBeCloseTo(3.84, 6);
      expect(him.mob.x).toBeGreaterThan(5.5);
      expect(him.mob.x).toBeLessThan(7.4);
    }
  });
});
