import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { audio } from '@/lib/audio';
import { layHomeGround, mountGround, unmountGround } from '@/game/ground';
import { BALL_R, useSiegeStore, type Cannonball } from '@/game/siege';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig } from '@/game/types';
import { block, plate } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import Cannonballs from './Cannonballs';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const RUINS = 'template-08';
let mounted: Mounted;

/** the height at which a ball dropped from 12 m over whatever ground is there bursts */
async function dropped(from: number, world: string | null = null): Promise<number> {
  const ball: Cannonball = { id: 1, pos: { x: 0, y: from, z: 0 }, vel: { x: 0, y: 0, z: 0 }, byPlayer: true, world };
  await mounted.change(() => { useSiegeStore.getState().addBall(ball); });
  for (let i = 0; i < 400 && useSiegeStore.getState().balls.length; i++) await mounted.frames(1, 1 / 120);
  return ball.pos.y;
}

beforeEach(async () => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  useGameStore.getState().newGame(HERO);
  useGameStore.setState({ notify: () => {}, buildings: [] } as never);
  useSiegeStore.setState({ balls: [] });
  mounted = await mountScene(createElement(Cannonballs));
});
afterEach(async () => {
  await mounted.unmount();
  layHomeGround(null);
  unmountGround();
  vi.restoreAllMocks();
});

describe('a cannonball', () => {
  // (it falls up to 15 cm in one of these frames)
  const at = (y: number, ground: number) => { expect(y).toBeGreaterThan(ground - 0.2); expect(y).toBeLessThan(ground + BALL_R + 0.05); };

  it('bursts on the ground under it: the meadow, a hill at home, the land of another world', async () => {
    at(await dropped(12), 0);
    layHomeGround(block(0, 0, 8, 8, 6));
    at(await dropped(18), 6);
    mountGround(RUINS, plate(0, 15, 0, 60));
    useGameStore.setState({ destination: RUINS });
    at(await dropped(27, RUINS), 15);
  });
});
