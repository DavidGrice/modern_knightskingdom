// The storm over Cedric's castle: when it is there, how its lightning comes, and that it is gentle to whoever asks for that.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { mulberry32 } from '@/lib/rng';
import { airHere } from './air';
import { AIRS, FAIR } from './data/airs';
import { gameClock } from './clock';
import { worldEnv } from './env';
import { playerState } from './playerState';
import { useAppStore } from './store/appStore';
import { useGameStore } from './store/gameStore';
import { runSessionResetHooks } from './store/sessionHooks';
import { glowOf, lastBolt, SOFT_BOLT, stepStorm, STORM } from './storm';
import { storm } from './stormNow';

const played: number[] = [], settings = useAppStore.getState().settings;
beforeEach(() => {
  runSessionResetHooks();
  played.length = 0;
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(3));
  vi.spyOn(audio, 'play').mockImplementation(((_: string, volume: number) => { played.push(volume); return null; }) as never);
  useGameStore.setState({ destination: 'template-05', defeatedCedric: false, interior: null });
  Object.assign(playerState, { x: STORM.x, z: STORM.z });
  Object.assign(worldEnv, { flash: 0, under: 0 });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  runSessionResetHooks();
  useAppStore.setState({ settings });
  useGameStore.setState({ destination: null, defeatedCedric: false });
  Object.assign(playerState, { x: 0, z: 0 });
  Object.assign(worldEnv, { flash: 0, under: 0 });
});

const STEP = 1 / 30;
/** goes on for so many seconds, as the game does, and tells of every bolt: when, how bright it made the sky, and where it was */
function goOn(seconds: number) {
  const bolts: { at: number; flash: number; off: number; from: number; most: number }[] = [];
  let nth = lastBolt()?.nth;
  for (let t = 0; t < seconds; t += STEP) {
    worldEnv.flash = Math.max(0, worldEnv.flash - 3.2 * STEP);
    const before = worldEnv.flash;
    gameClock.advance(STEP);
    stepStorm(STEP);
    const bolt = lastBolt();
    if (bolt && bolt.nth !== nth) {
      nth = bolt.nth;
      bolts.push({ at: t, flash: worldEnv.flash - before, off: Math.hypot(bolt.x - STORM.x, bolt.z - STORM.z), from: Math.hypot(bolt.x - playerState.x, bolt.z - playerState.z), most: 0 });
    }
    if (bolt && bolts.length) bolts[bolts.length - 1].most = Math.max(bolts[bolts.length - 1].most, glowOf(bolt));
  }
  return bolts;
}

describe("Cedric's storm", () => {
  it('strikes now and then, over his valley and never close by, and is heard after it is seen', () => {
    const bolts = goOn(600);
    expect(bolts.length).toBeGreaterThan(30);
    expect(bolts.length).toBeLessThan(86);
    for (let i = 1; i < bolts.length; i++) expect(bolts[i].at - bolts[i - 1].at).toBeGreaterThan(6.9);
    for (const { off, from } of bolts) expect([off < STORM.across * 1.3, from > 60]).toEqual([true, true]);
    expect(bolts.some(({ flash }) => flash > 0.9)).toBe(true);
    expect(played.length).toBeGreaterThan(bolts.length * 0.8);
  });

  it('is one flash and no flicker: brighter for an instant, and from then on only less', () => {
    const bolt = { x: 0, y: 0, z: 0, strength: 1, gentle: false, nth: 1 };
    const seen = Array.from({ length: 20 }, (_, i) => glowOf({ ...bolt, since: i * 0.03 }));
    expect(seen[0]).toBe(1);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeLessThanOrEqual(seen[i - 1]);
    expect(seen.at(-1)).toBe(0);
  });

  it.each([
    ['less movement', () => vi.stubGlobal('window', Object.assign(Object.create(globalThis.window ?? null), { matchMedia: () => ({ matches: true }) }))],
    ['stronger contrast', () => useAppStore.setState({ settings: { ...settings, strongContrast: true } })],
  ])('comes softly for whoever has asked for %s: the sky hardly brightens, and the cloud glows up bit by bit', (_, ask) => {
    ask();
    const bolts = goOn(300);
    expect(bolts.length).toBeGreaterThan(10);
    for (const { flash, most } of bolts) expect([flash <= SOFT_BOLT, most <= 0.3]).toEqual([true, true]);
    const slow = Array.from({ length: 80 }, (__, i) => glowOf({ x: 0, y: 0, z: 0, strength: 1, gentle: true, nth: 1, since: i / 30 }));
    for (let i = 1; i < slow.length; i++) expect(Math.abs(slow[i] - slow[i - 1])).toBeLessThan(0.025);
  });

  it('lights no land but its own: at home there is only a glow in the south-west, and no thunder', () => {
    useGameStore.setState({ destination: null });
    Object.assign(playerState, { x: 0, z: 0 });
    const bolts = goOn(200);
    expect(bolts.length).toBeGreaterThan(8);
    expect(bolts.every(({ flash }) => flash <= 0)).toBe(true);
    expect(played).toEqual([]);
  });

  it('goes when Cedric is beaten, and comes back with him, neither at once', () => {
    goOn(1);
    expect(storm.stands).toBe(1);
    expect(airHere('template-05').storm).toBeCloseTo(1, 6);
    useGameStore.setState({ defeatedCedric: true });
    goOn(10);
    expect(storm.stands).toBeGreaterThan(0.5);
    goOn(40);
    expect(storm.stands).toBe(0);
    expect(goOn(60)).toEqual([]);
    const after = airHere('template-05');
    expect([after.storm, after.mist < 0.2, after.lamp[0] > AIRS['template-05'].lamp[0] + 0.3, after.lamp[0] < FAIR.lamp[0]]).toEqual([0, true, true, true]);
    useGameStore.setState({ defeatedCedric: false });
    goOn(40);
    expect(storm.stands).toBe(1);
  });

  it('is gone once his castle is taken from him, but not for one who has won it back for him', () => {
    const { war } = useGameStore.getState();
    useGameStore.setState({ war: { ...war, castle: 4 } });
    stepStorm(STEP);
    expect(storm.stands).toBe(0);
    runSessionResetHooks();
    useGameStore.setState({ alliance: 'cedric' });
    stepStorm(STEP);
    expect(storm.stands).toBe(1);
    useGameStore.setState({ alliance: null, war });
  });

  it('is as the save has it from the first moment on', () => {
    useGameStore.setState({ defeatedCedric: true });
    stepStorm(STEP);
    expect(storm.stands).toBe(0);
  });
});
