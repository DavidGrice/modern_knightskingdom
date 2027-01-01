// The music against a stand-in for the browser's: what it asks for, what plays, and when one piece gives way to another.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readTakes, type PieceId, type Take } from '@/game/data/music';

/** what the file that lists them says */
let takes: Partial<Record<PieceId, Take[]>> = {};
let asked: string[] = [];

class Param {
  value = 1;
  setValueAtTime(to: number) { this.value = to; }
  linearRampToValueAtTime(to: number) { this.value = to; }
  setTargetAtTime(to: number) { this.value = to; }
  cancelScheduledValues() {}
}
/** the gains made, in turn: the first is what all of it goes through */
let gains: { gain: Param }[] = [];
const node = <T extends object>(more: T) => ({ connect: (to: unknown) => to, disconnect() {}, ...more });
let contexts = 0;
class FakeContext {
  state = 'running'; currentTime = 0; destination = {};
  constructor() { contexts++; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  createGain() { const made = node({ gain: new Param() }); gains.push(made); return made; }
  createMediaElementSource() { return node({}); }
}
/** every element made, and whether it plays */
let all: FakeAudio[] = [];
let refuses: string | null = null;
class FakeAudio {
  loop = false; currentTime = 0; preload = ''; playing = false;
  onended: (() => void) | null = null; onerror: (() => void) | null = null;
  constructor(readonly url: string) { all.push(this); }
  play() {
    if (refuses) return Promise.reject(Object.assign(new Error('no'), { name: refuses }));
    this.playing = true;
    return Promise.resolve();
  }
  pause() { this.playing = false; }
  removeAttribute() {}
  load() {}
}
const heard = () => all.filter((one) => one.playing).map((one) => one.url.replace('/music/', ''));
/** so many seconds go by */
const later = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);

/** somebody clicks, and the list of what there is comes in */
const touched = () => { music.unlock(); return later(0); };

let music: typeof import('./music').music;
let sounds: typeof import('./audio').audio;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('window', {});
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('Audio', FakeAudio);
  vi.spyOn(Math, 'random').mockReturnValue(0);
  gains = []; all = []; refuses = null; contexts = 0;
  asked = [];
  takes = Object.fromEntries((['title', 'home', 'night', 'road', 'battle', 'hall'] satisfies PieceId[]).map((id) => [id, [{ file: `${id}.mp3` }]]));
  vi.stubGlobal('fetch', async (url: string) => { asked.push(url); return { ok: true, json: async () => takes }; });
  vi.resetModules();
  ({ music } = await import('./music'));
  ({ audio: sounds } = await import('./audio'));
  music.setVolumes(.8, .5);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the music', () => {
  it('waits for the first click, as a browser does', async () => {
    music.want('title');
    await later(5);
    expect(all).toEqual([]);
    await touched();
    expect(heard()).toEqual(['title.mp3']);
    expect(all[0].loop).toBe(true);
  });

  it('asks for nothing while it is off, nor for a piece that is not there', async () => {
    music.setVolumes(.8, 0);
    await touched();
    music.want('home');
    await later(300);
    expect([all.length, contexts, asked]).toEqual([0, 0, []]);
    delete takes.home;
    music.setVolumes(.8, .5);
    await later(300);
    expect([all.length, contexts, asked]).toEqual([0, 0, ['/music/pieces.json']]);
  });

  it('stops when it is turned off, and comes back', async () => {
    await touched();
    music.want('home');
    music.setVolumes(0, .5);
    await later(1);
    expect(heard()).toEqual([]);
    music.setVolumes(.8, .5);
    expect(heard()).toEqual(['home.mp3']);
  });

  it('is as loud as both of its sliders say, softer in a pause and while somebody speaks', async () => {
    await touched();
    music.want('home');
    const loud = () => +gains[0].gain.value.toFixed(3);
    expect(loud()).toBe(.28);
    music.setSoft(true);
    expect(loud()).toBe(.112);
    music.setSoft(false);
    const speaks = vi.spyOn(sounds, 'speaking', 'get').mockReturnValue(true);
    await later(.5);
    expect(loud()).toBe(.098);
    speaks.mockReturnValue(false);
    await later(.5);
    expect(loud()).toBe(.28);
  });

  it('plays a calm piece once, and then lets it be quiet for a minute or more', async () => {
    await touched();
    music.want('home');
    expect(all[0].loop).toBe(false);
    all[0].playing = false;
    all[0].onended!();
    await later(59);
    expect(all.length).toBe(1);
    await later(2);
    expect(heard()).toEqual(['home.mp3']);
  });

  it('goes over to another only once one has been there for a while', async () => {
    await touched();
    music.want('home');
    await later(20);
    music.want('road');
    await later(2);
    music.want('home');
    await later(10);
    expect(heard()).toEqual(['home.mp3']);
    music.want('road');
    await later(3.5);
    expect(heard()).toEqual(['home.mp3', 'road.mp3']); // (the one goes as the other comes)
    await later(4);
    expect(heard()).toEqual(['road.mp3']);
  });

  it('breaks into a fight at once, and goes on afterwards where it was', async () => {
    await touched();
    music.want('home');
    all[0].currentTime = 42;
    music.want('battle');
    expect(heard()).toContain('battle.mp3');
    await later(60);
    expect(heard()).toEqual(['battle.mp3']);
    music.want('home');
    await later(8);
    expect(heard()).toEqual(['home.mp3']);
    expect(all.at(-1)!.currentTime).toBe(42);
  });

  it('does not keep one waiting for the quiet to end who comes to another place', async () => {
    await touched();
    music.want('home');
    all[0].playing = false;
    all[0].onended!();
    music.want('night');
    await later(9);
    expect(heard()).toEqual(['night.mp3']);
  });

  it('goes quiet where there is no piece, rather than playing on', async () => {
    delete takes.battle;
    await touched();
    music.want('home');
    music.want('battle');
    await later(8);
    expect(heard()).toEqual([]);
  });

  it('takes the takes of a piece in turn', async () => {
    takes.home = [{ file: 'a.mp3' }, { file: 'b.mp3' }];
    await touched();
    music.want('home');
    for (let i = 0; i < 2; i++) {
      all.at(-1)!.playing = false;
      all.at(-1)!.onended!();
      await later(61);
    }
    expect(all.map((one) => one.url)).toEqual(['/music/a.mp3', '/music/b.mp3', '/music/a.mp3']);
  });

  it('asks once for a file that is not there', async () => {
    await touched();
    music.want('home');
    all[0].onerror!();
    await later(600);
    expect(all.length).toBe(1);
  });

  it('waits for the next click where a browser will not have it yet', async () => {
    refuses = 'NotAllowedError';
    await touched();
    music.want('home');
    await later(5);
    expect(all.length).toBe(1);
    refuses = null;
    await touched();
    expect(heard()).toEqual(['home.mp3']);
  });

  it('stands still while nobody sees the game, and goes on after', async () => {
    await touched();
    music.want('home');
    music.setAway(true);
    music.want('battle');
    await later(30);
    expect(heard()).toEqual([]);
    music.setAway(false);
    expect(heard()).toContain('battle.mp3');
  });

  it('does without, where there is no list of what there is', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
    await touched();
    music.want('home');
    await later(300);
    expect(all).toEqual([]);
  });
});

describe('the list of what there is', () => {
  it('is read as far as it makes sense', () => {
    expect(readTakes({ home: [{ file: 'home.mp3', level: .8 }, { file: '../save.json' }, { file: 'b.ogg', level: 90 }, {}], jig: [{ file: 'jig.mp3' }], night: 'night.mp3', road: [] }))
      .toEqual({ home: [{ file: 'home.mp3', level: .8 }, { file: 'b.ogg' }] });
    expect([readTakes(null), readTakes('x'), readTakes([])]).toEqual([{}, {}, {}]);
  });
});
