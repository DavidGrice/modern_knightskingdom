// When the castles of the worlds and of the challenge grounds open and shut.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { ownToWorld } from '@/lib/math';
import { UNIT } from '@/lib/scale';
import { campaignGateWorked } from './campaign';
import { castleStands, castleStandsOpen, tendCastle, workGate } from './castleGates';
import { castleFootOf } from './challengeGrounds/plan';
import { CAMPAIGN, CAMPAIGN_BEATS, type CampaignTrigger } from './data/campaign';
import { CASTLE_AT, CASTLES, type CastleWorld } from './data/castles';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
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

describe('the castle of a challenge ground', () => {
  /** the player on the way into one, so many units from the foot of its bridge (towards the castle: less than 0), as far as they are in its challenge */
  const by = (ground: string, v: number, beat: number, u = 0) => {
    useGameStore.setState({ destination: ground, campaign: { [ground]: beat } });
    const { x, z } = ownToWorld(castleFootOf(ground), u * UNIT, v * UNIT);
    tendCastle(ground, x, z);
    const { drawbridge, portcullis } = castleStands(ground);
    return [drawbridge, portcullis];
  };
  const beatOf = (ground: string, what: (wait: CampaignTrigger) => boolean) => CAMPAIGN_BEATS[ground].findIndex((beat) => 'wait' in beat && what(beat.wait));
  const FIRST = 'challenge-1', [bridge, gate] = (['drawbridge', 'portcullis'] as const).map((act) => beatOf(FIRST, (wait) => 'act' in wait && wait.act === act));
  beforeEach(() => { vi.spyOn(audio, 'play').mockImplementation((() => null) as never); });
  afterEach(() => useGameStore.setState({ destination: null, campaign: {} }));

  it('is opened by the player at the first, the bridge and then the gate, each heard once as it is worked', () => {
    expect(by(FIRST, 200, bridge)).toEqual([false, false]);
    const st = useGameStore.getState();
    campaignGateWorked(st, 'drawbridge', workGate);
    expect(useGameStore.getState().campaign[FIRST]).toBe(bridge + 1);
    // (from where it is worked they are out of its way)
    const { drawbridge: from, portcullis: before } = CAMPAIGN[FIRST].gates!, foot = castleFootOf(FIRST), z = foot.z - WORLD_DESTINATION_BY_ID[FIRST].origin.z;
    expect(by(FIRST, (z - from.z) / UNIT, bridge + 1)).toEqual([true, false]);
    expect([vi.mocked(audio.play).mock.calls, vi.mocked(audio.playAt).mock.calls]).toEqual([[['drawbridge', 0.8]], []]);
    // over the bridge, up to the gate, which goes up before them
    expect(by(FIRST, (z - before.z) / UNIT, gate)).toEqual([true, false]);
    campaignGateWorked(useGameStore.getState(), 'portcullis', workGate);
    expect(by(FIRST, (z - before.z) / UNIT, gate + 1)).toEqual([true, true]);
    expect([vi.mocked(audio.play).mock.calls.map(([name]) => name), vi.mocked(audio.playAt).mock.calls]).toEqual([['drawbridge', 'portcullis'], []]);
  });

  it('waits with its bridge for whoever stands under it', () => {
    by(FIRST, 200, bridge);
    for (const v of [5, -40, -100]) expect(by(FIRST, v, bridge + 1), `${v}`).toEqual([false, false]);
    expect(by(FIRST, 40, bridge + 1)).toEqual([true, false]);
  });

  it('is shut at the next three until the danger is over, opens then before their eyes, and is heard', () => {
    const over = { 'challenge-2': beatOf('challenge-2', (wait) => 'build' in wait), 'challenge-3': beatOf('challenge-3', (wait) => 'place' in wait), 'challenge-4': beatOf('challenge-4', (wait) => 'down' in wait) };
    for (const [ground, beat] of Object.entries(over)) {
      vi.mocked(audio.playAt).mockClear();
      expect([0, beat].map((at) => by(ground, 600, at)), ground).toEqual([[false, false], [false, false]]);
      expect(audio.playAt).not.toHaveBeenCalled();
      expect(by(ground, 600, beat + 1)).toEqual([true, true]);
      const { x, z } = castleFootOf(ground);
      expect(vi.mocked(audio.playAt).mock.calls).toEqual([['drawbridge', x, z]]);
    }
  });

  it('is open at the last two, and at every one of them once its challenge is done', () => {
    for (const ground of ['challenge-5', 'challenge-6']) expect(by(ground, 600, 0)).toEqual([true, true]);
    for (const ground of Object.keys(CAMPAIGN)) {
      tendCastle(null, 0, 0);
      expect(by(ground, 600, CAMPAIGN_BEATS[ground].length)).toEqual([true, true]);
      expect(castleStandsOpen(ground)).toBe(true);
    }
  });
});
