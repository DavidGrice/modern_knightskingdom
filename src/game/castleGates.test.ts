// When the castles of the worlds open and shut.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { ownToWorld } from '@/lib/math';
import { UNIT } from '@/lib/scale';
import { castleStandsOpen, tendCastle } from './castleGates';
import { CASTLE_AT, CASTLES, type CastleWorld } from './data/castles';
import { worldEnv } from './env';
import { useGameStore } from './store/gameStore';

const DAY = 0.5, NIGHT = 0.95;
const NOTHING = { alliance: null, defeatedCedric: false } as const;
/** the player at a place that is told in units from the foot of a castle's bridge, for one look */
const at = (world: CastleWorld, u: number, v: number) => {
  const { x, z } = ownToWorld(CASTLE_AT[world], u * UNIT, v * UNIT);
  tendCastle(world, x, z);
  return castleStandsOpen(world);
};
const away = (world: CastleWorld) => at(world, 0, 600);

beforeEach(() => {
  useGameStore.setState(NOTHING);
  vi.spyOn(audio, 'playAt').mockImplementation(() => {});
});
afterEach(() => {
  tendCastle(null, 0, 0);
  useGameStore.setState(NOTHING);
  vi.restoreAllMocks();
});

describe('the castle of a world', () => {
  it.each(['template-01', 'template-06'] as const)('is open while the court sits, and shut for the night: %s', (world) => {
    worldEnv.time = DAY;
    expect([castleStandsOpen(world), away(world)]).toEqual([true, true]);
    worldEnv.time = NIGHT;
    expect(away(world)).toBe(false);
    worldEnv.time = DAY;
    expect(away(world)).toBe(true);
  });

  it('is shut to everybody but his own men while it is Cedric’s', () => {
    worldEnv.time = DAY;
    expect(away('template-05')).toBe(false);
    useGameStore.setState({ alliance: 'leo' });
    expect(away('template-05')).toBe(false);
    useGameStore.setState({ alliance: 'cedric' });
    expect(away('template-05')).toBe(true);
    useGameStore.setState({ alliance: 'leo', defeatedCedric: true });
    expect(away('template-05')).toBe(true);
  });

  it('is there as it should be when one arrives, and is heard when it moves after that, once', () => {
    worldEnv.time = NIGHT;
    away('template-01');
    expect(audio.playAt).not.toHaveBeenCalled();
    worldEnv.time = DAY;
    for (let i = 0; i < 3; i++) away('template-01');
    expect(audio.playAt).toHaveBeenCalledTimes(1);
    expect(audio.playAt).toHaveBeenCalledWith('drawbridge', CASTLE_AT['template-01'].x, CASTLE_AT['template-01'].z);
  });

  it('shuts nobody in, nor comes down on anybody', () => {
    worldEnv.time = DAY;
    away('template-01');
    worldEnv.time = NIGHT;
    // at the throne, in the gate, on the bridge, at the end of it
    for (const v of [-161, -100, -40, 5]) expect(at('template-01', 0, v), `${v}`).toBe(true);
    expect(at('template-01', 0, 40)).toBe(false);
    worldEnv.time = DAY;
    for (const v of [5, -40]) expect(at('template-01', 0, v), `${v}`).toBe(false);
    expect(at('template-01', 100, 5)).toBe(true); // (beside it)
  });

  it('is open to whoever is within as the game begins', () => {
    worldEnv.time = NIGHT;
    expect(at('template-01', 0, -161)).toBe(true);
    expect(away('template-01')).toBe(false);
  });

  it('is another matter wherever there is none', () => {
    worldEnv.time = DAY;
    expect(['template-02', 'home'].map(castleStandsOpen)).toEqual([false, false]);
    expect(Object.keys(CASTLE_AT)).toEqual(Object.keys(CASTLES));
  });
});
