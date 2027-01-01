import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { isBark, soundUrl } from '@/lib/audioCatalog';
import { listen } from '@/testing/voices';
import { bark, resetBarks } from './barks';
import { COMPANION_LINES } from './data/companion';
import { NPC_BY_ID } from './data/npcs';
import { LATER_NAMES, VILLAGER_NAMES } from './data/villagers';
import { lineOf, linesOf, voiceNamed, VOICES, wordsOfLine, type VoiceId } from './data/voiceLines';
import { captainAtBay, captainCalls } from './captainWords';
import { KEEPERS } from './encounters/keepers';
import { useSubtitle } from './subtitles';
import { useGameStore } from './store/gameStore';
import { gameClock } from './clock';
import { playerState } from './playerState';
import { villagerMobs, resetVillagerMobs } from './villagerMobs';
import { worldEnv } from './env';
import { inPassing, resetVillageVoices, stepVoices, traderGreets, traderSays } from './villageVoices';
import { callAs, captainCallsOut, captainSpeaks, folkSpeaks, pickLine, resetVoices, say, speaker, TAM_SPEAKS, villagerSpeaks } from './voices';
import { begin } from '@/testing/session';

const ALL = Object.keys(VOICES) as VoiceId[];
const MAN = { headDonor: 'minifiggenericgood00' }, WOMAN = { headDonor: 'minifigprincessstorm00' };

beforeEach(() => {
  resetVoices();
  resetBarks();
  resetVillageVoices();
  useSubtitle.setState({ line: null });
  for (const other of ['play', 'playAt', 'playOnDemand'] as const) vi.spyOn(audio, other).mockImplementation((() => null) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  audio.barksMuted = false;
});

describe('what the new voices have recorded', () => {
  it('is one file to a line, which can be put in another\'s place', () => {
    expect(soundUrl('voices/man_old/hello_day')).toBe('/assets/voices/man_old/hello_day.mp3');
    for (const voice of ALL) for (const line of linesOf(voice)) expect(`${voice}/${line}`).toMatch(/^[a-z_]+\/[a-z_]+\d*$/);
    expect(ALL.reduce((n, voice) => n + linesOf(voice).length, 0)).toBe(226);
  });

  it('is enough for everybody of the folk to greet, to work, to fight and to go to bed', () => {
    for (const voice of ['man_young', 'man_grown', 'man_old', 'woman_young', 'woman_grown', 'woman_old'] as const) {
      expect(linesOf(voice)).toEqual(expect.arrayContaining([
        'hello_morning', 'hello_day', 'hello_evening', 'hello_night', 'passing', 'alarm', 'siege', 'won', 'supper', 'sleep', 'guard_order', 'guard_foe', 'guard_down',
        'work_lumberjack', 'work_miner', 'work_farmer', 'work_herbalist', 'work_fisherman', 'work_merchant', 'work_builder', 'work_idle',
      ]));
    }
  });

  it('is word for word what the game writes: Tam\'s talk, the captains\' calls, and what somebody has to say at their door', () => {
    for (const words of COMPANION_LINES) expect(lineOf('tam', words), words).toMatch(/^talk_/);
    for (const deed of [undefined, 'escaped', 'robbed', 'won', 'felled', 'defended', 'ransomed'] as const) for (const n of [0, 1, 2]) {
      const words = captainCalls({ n, rank: 3, deed } as never);
      expect([lineOf('captain_man', words), lineOf('captain_woman', words)], words).toEqual([expect.stringMatching(/^call_/), expect.stringMatching(/^call_/)]);
    }
    for (const name of ['a', 'ab', 'abc']) expect(lineOf('captain_woman', captainAtBay({ rank: 1, name } as never))).toMatch(/^call_/);
    const written = new Set([...Object.values(NPC_BY_ID).flatMap(({ lines }) => lines), ...Object.values(KEEPERS).flat().flatMap(({ calls }) => (typeof calls === 'string' ? [calls] : []))]);
    for (const voice of ALL) for (const line of linesOf(voice)) if (line.startsWith('name_')) expect([...written].some((words) => lineOf(voice, words) === line), line).toBe(true);
  });
});

describe('who speaks with which voice', () => {
  it('is settled by who they are: the same for good, a man\'s or a woman\'s, and all six are heard', () => {
    const all = [...VILLAGER_NAMES, ...LATER_NAMES].map((name, i) => villagerSpeaks({ id: `v${i + 1}`, name }));
    expect([...VILLAGER_NAMES, ...LATER_NAMES].map((name, i) => villagerSpeaks({ id: `v${i + 1}`, name }))).toEqual(all);
    expect(new Set(all.map(({ voice }) => voice)).size).toBe(6);
    expect([all.find(({ name }) => name === 'Hilda')!.voice, all.find(({ name }) => name === 'Denise')!.voice]).toEqual([expect.stringMatching(/^woman/), expect.stringMatching(/^woman/)]);
    expect(all.find(({ name }) => name === 'Osric')!.voice).toMatch(/^man/);
    for (const { pitch } of all) expect(Math.abs(pitch - 1)).toBeLessThan(0.0701);
    expect(new Set(all.map(({ pitch }) => pitch)).size).toBeGreaterThan(30);
  });

  it('is who has recorded a line of their own, for those whom everybody knows', () => {
    expect([voiceNamed('Alric'), voiceNamed('Beda'), voiceNamed('Sir Godfrey'), voiceNamed('Osric')]).toEqual(['man_old', 'woman_grown', 'man_grown', null]);
    for (const npc of Object.values(NPC_BY_ID)) {
      if (npc.greetSound !== 'villager') continue;
      const { voice } = folkSpeaks(npc.name, npc.config);
      expect(VOICES[voice].woman, npc.name).toBe(/queenleonora|princessstorm/.test(npc.config.headDonor));
      expect(npc.lines.some((words) => lineOf(voice, words)?.startsWith('name_')), npc.name).toBe(true);
    }
  });

  it('is one of two for a captain', () => {
    expect([captainSpeaks('Captain Ulf', MAN).voice, captainSpeaks('Captain Agnes', WOMAN).voice]).toEqual(['captain_man', 'captain_woman']);
  });
});

describe('saying it', () => {
  const edda = speaker('v2', 'Edda', true);

  it('is heard, and read under their name', () => {
    const { said, spy } = listen(true);
    spy.mockImplementationOnce((name) => { said.push(name); audio.voiceListener?.({ name }); });
    expect(say(edda, 'hello_day')).toBe(true);
    expect(said).toEqual([`voices/${edda.voice}/hello_day`]);
    expect(useSubtitle.getState().line).toEqual({ speaker: 'Edda', text: 'Good day.' });
    expect(spy.mock.calls[0][6]).toEqual({ pitch: edda.pitch, pan: 0 });
  });

  it('waits for nobody: while one speaks, whoever only passes says nothing, and an answer to the player cuts in', () => {
    const { said } = listen(true);
    vi.spyOn(audio, 'speaking', 'get').mockReturnValue(true);
    expect([say(edda, 'passing'), say(edda, 'hello_day', { cuts: true })]).toEqual([false, true]);
    expect(said).toHaveLength(1);
  });

  it('comes from where they stand, and not from too far off', () => {
    const { spy } = listen(true);
    Object.assign(playerState, { x: 0, z: 0, yaw: 0 });
    say(edda, 'passing', { at: { x: 5, z: 0 } });
    say(edda, 'passing', { at: { x: 42, z: 0 } });
    expect(say(edda, 'passing', { at: { x: 69, z: 0 } })).toBe(false);
    expect(spy.mock.calls.map(([, volume]) => Math.round(volume! * 100))).toEqual([90, 45]);
    expect(spy.mock.calls[0][6]!.pan).toBeGreaterThan(0.5);
  });

  it('never says the same thing twice in a row, nor what has just been said, while there is something else', () => {
    listen(true);
    for (let i = 0, was = ''; i < 60; i++) {
      const line = pickLine(edda, ['passing', 'work_miner', 'hello_day'])!;
      expect(line).not.toBe(was);
      say(edda, was = line);
    }
    say(edda, 'hello_day');
    expect(pickLine(speaker('x', 'Osric', false), ['hello_day', 'passing'])).toBe('passing');
    expect([pickLine(edda, ['hello_day']), pickLine(edda, ['sings'])]).toEqual(['hello_day', null]);
  });

  it('does what was there before where a recording is missing, and asks for no more once three were not there', () => {
    const { said } = listen(), or = vi.fn();
    for (let i = 0; i < 5; i++) say(edda, 'hello_day', { or });
    expect([said.length, or.mock.calls.length]).toEqual([3, 5]);
    expect(say(edda, 'name_marit', { or })).toBe(false); // (one she has never recorded)
    expect(or).toHaveBeenCalledTimes(6);
  });

  it('is silenced by the option, which has all of it read as before', () => {
    const { said } = listen(true), or = vi.fn();
    audio.barksMuted = true;
    say(edda, 'hello_day', { or });
    callAs(captainSpeaks('Captain Ulf', MAN), 'Nice walls. It would be a shame to climb them.');
    expect([said, or.mock.calls.length, useSubtitle.getState().line]).toEqual([[], 1, { speaker: 'Captain Ulf', text: 'Nice walls. It would be a shame to climb them.' }]);
    expect(isBark('voices/man_old/hello_day')).toBe(true);
  });
});

describe('where they are heard', () => {
  it('a captain calls out, and then the band; without the recordings the pack hails and the words are read', () => {
    const heard = listen(true), words = captainCalls({ n: 0, rank: 1 } as never);
    captainCallsOut('Captain Agnes Heron', WOMAN, words);
    heard.end();
    expect(heard.said).toEqual([`voices/captain_woman/${lineOf('captain_woman', words)}`, expect.stringMatching(/^voices\/raider_(wo)?man\/come$/)]);
    expect(audio.playOnDemand).not.toHaveBeenCalled();
    resetVoices();
    listen();
    captainCallsOut('Captain Agnes Heron', WOMAN, words);
    expect(vi.mocked(audio.playOnDemand).mock.calls[0][0]).toBe('greeting_raider');
    expect(useSubtitle.getState().line).toEqual({ speaker: 'Captain Agnes Heron', text: words });
  });

  it('a raider struck, one who falls, a captain who falls and a guard knocked down say so, in place of the grunt and never beside it', () => {
    const { said } = listen(true), at = { x: playerState.x, z: playerState.z };
    bark('raiderStruck', { at, by: { n: 7 }, now: 0 });
    bark('raiderFalls', { line: 'random_raider', speaker: 'Bandit', at, by: { n: 8 }, now: 10 });
    bark('raiderFalls', { line: 'random_raider', speaker: 'Captain Ulf', at, by: { n: 9, captain: { name: 'Captain Ulf', look: MAN as never } }, now: 30 });
    bark('defenderDown', { at, by: { guard: { id: 'v1', name: 'Osric' } }, now: 50 });
    expect(said).toEqual(['voices/raider_man/struck', 'voices/raider_man/falls', 'voices/captain_man/falls', expect.stringMatching(/^voices\/man_\w+\/guard_down$/)]);
    expect(audio.playAt).not.toHaveBeenCalled();
    bark('raiderFalls', { line: 'random_gilbert', speaker: 'Gilbert the Bad', at, now: 70 });
    expect(vi.mocked(audio.playAt).mock.calls.map(([name]) => name)).toEqual(['random_gilbert']);
  });

  it('a captain who is a woman has no last words of her own recorded: she falls as a raider always has', () => {
    const { said } = listen(true), at = { x: playerState.x, z: playerState.z };
    bark('raiderFalls', { line: 'random_raider', speaker: 'Captain Agnes', at, by: { captain: { name: 'Captain Agnes', look: WOMAN as never } }, now: 0 });
    expect([said, vi.mocked(audio.playAt).mock.calls.length]).toEqual([[], 1]);
  });

  it('the merchant greets, trades and says goodbye', () => {
    const { said } = listen(true);
    worldEnv.time = 0.4;
    traderGreets();
    traderSays('sold');
    traderSays('sold');
    traderSays('bye');
    worldEnv.time = 0.7;
    traderGreets();
    expect(said.map((name) => name.split('/')[2])).toEqual(['hello', 'sold', 'bye', 'closing']);
  });

  it('a greeting is told by the words it begins with', () => {
    const says = (words: string) => lineOf('woman_grown', words);
    expect(['Good morning, David.', 'Good day, friend.', 'Good day! Have you come for the riddles?', 'A late hour to be out.', 'Good days!', 'Halt!'].map(says))
      .toEqual(['hello_morning', 'hello_day', 'hello_day', 'hello_night', null, null]);
  });

  it('Tam\'s words on the screen are the ones he says', () => {
    const { said } = listen(true);
    const notes: string[] = [];
    useGameStore.setState({ notify: (text: string) => { notes.push(text); } } as never);
    for (let i = 0; i < 8; i++) useGameStore.getState().greetCompanion();
    expect(notes).toEqual(said.map((name) => `Tam: "${wordsOfLine('tam', name.split('/')[2])}"`));
    for (let i = 1; i < 8; i++) expect(said[i]).not.toBe(said[i - 1]);
    expect(TAM_SPEAKS.voice).toBe('tam');
  });
});

describe('the folk, as the player comes by', () => {
  const osric = { id: 'v1', name: 'Osric', job: 'miner' } as never;
  const beat = (n = 1) => { for (let i = 0; i < n; i++) { gameClock.advance(0.3); stepVoices(null, 0.3); } };
  beforeEach(() => {
    begin({ villagers: [osric], destination: null, panel: 'none', paused: false, buildMode: false });
    resetVillagerMobs();
    villagerMobs.v1 = { x: 20, z: 0 };
    Object.assign(playerState, { x: 0, z: 0, riding: false });
    Object.assign(worldEnv, { time: 0.5, night: 0 });
  });

  it('have a word for them, once as they come near, and not again for a good while', () => {
    const { said } = listen(true);
    beat(5);
    expect(said).toEqual([]);
    playerState.x = 17;
    beat(40);
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(/^voices\/man_\w+\/(work_miner|passing|hello_day)$/);
    playerState.x = 0; beat(4); playerState.x = 17; beat(40);
    expect(said).toHaveLength(1);
    gameClock.advance(200);
    playerState.x = 0; beat(4); playerState.x = 17; beat(4);
    expect(said).toHaveLength(2);
    expect(said[1]).not.toBe(said[0]);
  });

  it('say nothing to somebody at a window, on horseback, or whom they are asleep to', () => {
    const { said } = listen(true);
    for (const how of [() => useGameStore.setState({ panel: 'shop' } as never), () => { playerState.riding = true; }, () => { villagerMobs.v1.abed = 'hut'; }]) {
      how();
      playerState.x = 0; beat(2); playerState.x = 17; beat(3);
      useGameStore.setState({ panel: 'none' } as never);
      playerState.riding = false;
    }
    expect(said).toEqual([]);
  });

  it('speak of their supper at the table, and of bed at night', () => {
    villagerMobs.v1.sits = { x: 0, z: 0 } as never;
    worldEnv.time = 0.87;
    expect(inPassing(osric)).toContain('supper');
    villagerMobs.v1.sits = undefined;
    worldEnv.night = 1;
    expect(inPassing(osric)).toEqual(['hello_night', 'sleep']);
  });
});
