import { describe, expect, it, vi } from 'vitest';

// The game's clock (clock.ts), the frame everything in the world runs on (useWorldFrame.ts) and
// the ticker that moves the one on in the other (WorldTicker.tsx). useFrame is collected, so a test runs the frames.
type Frame = (state: unknown, dt: number) => void;
const H = vi.hoisted(() => ({ frames: [] as { step: Frame; priority?: number }[] }));
vi.mock('@react-three/fiber', () => ({ useFrame: (step: Frame, priority?: number) => { H.frames.push({ step, priority }); } }));

import WorldTicker from '@/components/world/WorldTicker';
import { useWorldFrame } from '@/components/world/useWorldFrame';
import { MAX_STEP_S, gameClock, secondsUntil } from './clock';
import { useGameStore } from './store/gameStore';

const HERO = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const take = (mount: () => void) => { H.frames.length = 0; mount(); return H.frames[0]; };

describe('the game\'s clock', () => {
  it('starts late enough that a moment never set is long past', () => {
    expect(gameClock.now()).toBeGreaterThanOrEqual(60_000);
  });

  it('counts the seconds played, in ms', () => {
    const from = gameClock.now();
    gameClock.advance(0.5);
    gameClock.advance(0.25);
    expect(gameClock.now() - from).toBe(750);
  });

  it('tells how many seconds there are until a moment: the one that has begun counts, and there is none left once it is here', () => {
    const moment = gameClock.now() + 2500;
    const left = [0, 0.5, 1.5, 0.25, 0.25, 5].map((dt) => { gameClock.advance(dt); return secondsUntil(moment); });
    expect(left).toEqual([3, 2, 1, 1, 0, 0]);
  });
});

describe('a frame of the world', () => {
  it('is worth no more than the longest step, however long it took', () => {
    const seen: number[] = [];
    const { step } = take(() => useWorldFrame((_, dt) => { seen.push(dt); }));
    useGameStore.setState({ paused: false });
    for (const dt of [1 / 60, MAX_STEP_S, 600]) step({}, dt);
    expect(seen).toEqual([1 / 60, MAX_STEP_S, MAX_STEP_S]);
  });

  it('is not run while the game is paused', () => {
    let runs = 0;
    const { step } = take(() => useWorldFrame(() => { runs++; }));
    useGameStore.setState({ paused: true });
    step({}, 1 / 60);
    expect(runs).toBe(0);
    useGameStore.setState({ paused: false });
    step({}, 1 / 60);
    expect(runs).toBe(1);
  });
});

describe('the ticker', () => {
  it('runs before everything else in the frame, and moves the clock on in play, behind a panel and in build mode, not in a pause', () => {
    useGameStore.getState().newGame(HERO as never);
    const { step, priority } = take(() => { WorldTicker(); });
    expect(priority).toBeLessThan(0);
    const played = (state: object) => {
      useGameStore.setState({ paused: false, panel: 'none', buildMode: false, ...state } as never);
      const from = gameClock.now();
      for (let i = 0; i < 40; i++) step({}, 1 / 40);
      return Math.round(gameClock.now() - from);
    };
    expect(played({})).toBe(1000);
    expect(played({ panel: 'inventory' })).toBe(1000);
    expect(played({ buildMode: true })).toBe(1000);
    expect(played({ paused: true })).toBe(0);
  });
});
