'use client';
// Plays the game's music. Somebody says which piece goes with the moment (want: components/App.tsx for the menus,
// components/world/Music.tsx for the world), and this sees to the rest: that one piece gives way softly to the next, that it is
// quiet for a while after one has ended, and that nothing is asked for while the music is off.
//
// A piece is streamed (an <audio> element), not unpacked whole as the sounds are (lib/audio.ts): three minutes of it would be
// seventy megabytes. It goes through an AudioContext of its own, for the sounds' one stands still in a pause and the music only
// grows softer then; and through its gains, because an iPhone ignores an element's own volume.
import { PIECES, TAKES_URL, musicUrl, readTakes, type PieceId, type Take, type Takes } from '@/game/data/music';
import { audio } from './audio';
import { exposeDebug } from './debugHooks';

/** how loud a piece is at the top of its slider, for those recorded as loud as songs are today: behind everything else */
const LEVEL = 0.7;
/** seconds in which a piece comes in, and in which it goes */
const COMES = 2.5, GOES = 3.5;
/** the quiet after a piece (seconds), and what is left of it at most once another is wanted */
const QUIET = { least: 60, most: 180, anew: 8 };
/** for how long a piece has to be wanted before it takes another's place (seconds), but for one that begins at once: whoever
 *  rides along the edge of a place would hear nothing but changes */
const SETTLES = 3;
/** a piece that was cut off goes on where it was if it is wanted again within so many seconds */
const REMEMBERED = 240;
/** how much of it is left while somebody speaks, and in a pause; and how fast that comes and goes (seconds) */
const WHILE_SPOKEN = 0.35, WHILE_PAUSED = 0.4, GIVES_WAY = 0.25, COMES_BACK = 1.2;
/** how often it looks at what is wanted (milliseconds) */
const TICK = 250;

interface Deck { piece: PieceId; take: Take; element: HTMLAudioElement; gain: GainNode; source: MediaElementAudioSourceNode }

class Music {
  private ctx: AudioContext | null = null;
  /** what all of it goes through: the sliders, and giving way to a voice */
  private out: GainNode | null = null;
  private outAt = -1;
  private timer: ReturnType<typeof setInterval> | null = null;
  private level = 0;
  /** nobody has touched anything yet: no browser plays before */
  private locked = true;
  private wanted: PieceId | null = null;
  private wantedSince = 0;
  private deck: Deck | null = null;
  /** no piece begins before (seconds, by now()) */
  private quietUntil = 0;
  /** the piece heard last */
  private last: PieceId | null = null;
  /** where a piece was cut off, and when; and which of its takes is next */
  private cut = new Map<PieceId, { take: Take; from: number; at: number }>();
  private turn = new Map<PieceId, number>();
  /** files that could not be had: not asked for again */
  private lost = new Set<string>();
  /** what there is to play (public/music/pieces.json): asked for once, when there is somebody to hear it */
  private takes: Takes | 'asked' | null = null;
  private soft = false;
  private away = false;

  private now = (): number => performance.now() / 1000;

  /** the piece that goes with the moment; null for none */
  want(piece: PieceId | null): void {
    if (piece === this.wanted) return;
    this.wanted = piece;
    this.wantedSince = this.now();
    this.look();
  }

  /** how loud: all sounds' slider and the music's own, 0 to 1 each */
  setVolumes(master: number, music: number): void {
    this.level = master * music;
    this.look();
  }

  /** the game is paused, or its options are open */
  setSoft(on: boolean): void {
    this.soft = on;
    this.look();
  }

  /** nobody sees the game: its tab is hidden */
  setAway(on: boolean): void {
    this.away = on;
    if (on) {
      this.deck?.element.pause();
      this.ctx?.suspend().catch(() => {});
    } else if (this.ctx) {
      this.ctx.resume().catch(() => {});
      if (this.deck) this.play(this.deck);
    }
    this.look();
  }

  /** somebody pressed something: from now on a browser lets it play */
  unlock(): void {
    this.locked = false;
    this.timer ??= setInterval(this.look, TICK);
    this.look();
  }

  /** what is heard just now, for probes */
  get state() {
    const { wanted, deck, quietUntil } = this;
    return { wanted, piece: deck?.piece ?? null, file: deck?.take.file ?? null, at: deck?.element.currentTime ?? 0, quietFor: deck ? 0 : Math.max(0, quietUntil - this.now()) };
  }

  private takesOf(piece: PieceId): readonly Take[] {
    const { takes } = this;
    return (takes && takes !== 'asked' && takes[piece] || []).filter(({ file }) => !this.lost.has(file));
  }

  private async learn(): Promise<void> {
    this.takes = 'asked';
    const said: unknown = await fetch(TAKES_URL).then((answer) => (answer.ok ? answer.json() : {})).catch(() => ({}));
    this.takes = readTakes(said);
    this.look();
  }

  /** whoever is heard, and whether it should be somebody else */
  private look = (): void => {
    if (this.locked || this.away) return;
    if (this.level <= 0) {
      if (this.deck) this.leave(0.3);
      return;
    }
    if (!this.takes) void this.learn();
    this.setOut();
    const { wanted, deck } = this, now = this.now();
    if (deck?.piece === wanted) return;
    const next = wanted && this.takesOf(wanted).length ? wanted : null, atOnce = next && PIECES[next].atOnce;
    // (a piece that is not there leaves the last one nothing to give way to, and yet it does not belong here)
    if (deck) {
      if (!atOnce && now - this.wantedSince < SETTLES) return;
      this.leave(next === 'battle' ? 0.8 : GOES);
      if (next) this.begin(next);
      return;
    }
    if (!next) return;
    if (next !== this.last) this.quietUntil = Math.min(this.quietUntil, atOnce ? now : this.wantedSince + QUIET.anew);
    if (now >= this.quietUntil) this.begin(next);
  };

  private ready(): { ctx: AudioContext; out: GainNode } | null {
    if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0;
      this.outAt = 0;
      this.out.connect(this.ctx.destination);
      this.setOut();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return { ctx: this.ctx, out: this.out! };
  }

  private setOut(): void {
    if (!this.ctx || !this.out) return;
    const to = LEVEL * this.level * (audio.speaking ? WHILE_SPOKEN : 1) * (this.soft ? WHILE_PAUSED : 1);
    if (to === this.outAt) return;
    // (a third of the time: by then it is nearly there)
    this.out.gain.setTargetAtTime(to, this.ctx.currentTime, (to < this.outAt ? GIVES_WAY : COMES_BACK) / 3);
    this.outAt = to;
  }

  private begin(piece: PieceId): void {
    const on = this.ready();
    if (!on) return;
    const takes = this.takesOf(piece), now = this.now(), cut = this.cut.get(piece), goesOn = cut && now - cut.at < REMEMBERED && takes.includes(cut.take);
    const turn = this.turn.get(piece) ?? 0, take = goesOn ? cut.take : takes[turn % takes.length];
    if (!goesOn) this.turn.set(piece, turn + 1);
    this.cut.delete(piece);

    const element = new Audio(musicUrl(take.file));
    element.preload = 'auto';
    // (one of several takes does not begin anew: the next one follows it)
    element.loop = !!PIECES[piece].again && takes.length === 1;
    if (goesOn) element.currentTime = cut.from;
    const source = on.ctx.createMediaElementSource(element), gain = on.ctx.createGain();
    gain.gain.setValueAtTime(0, on.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(take.level ?? 1, on.ctx.currentTime + (PIECES[piece].comes ?? COMES));
    source.connect(gain).connect(on.out);
    const deck: Deck = { piece, take, element, gain, source };
    this.deck = deck;
    this.last = piece;
    element.onended = () => {
      if (this.deck === deck) this.deck = null;
      this.clear(deck);
      this.quietUntil = this.now() + (PIECES[piece].again ? 0 : QUIET.least + Math.random() * (QUIET.most - QUIET.least));
    };
    element.onerror = () => {
      this.lost.add(take.file);
      if (this.deck === deck) this.deck = null;
      this.clear(deck);
    };
    this.play(deck);
  }

  private play(deck: Deck): void {
    deck.element.play()?.catch((why: unknown) => {
      // the browser wants to see a click first after all: the next one unlocks it. (A file that is not there says so by its own error.)
      if ((why as Error)?.name !== 'NotAllowedError' || this.deck !== deck) return;
      this.deck = null;
      this.clear(deck);
      this.locked = true;
    });
  }

  /** the piece that plays goes, in so many seconds */
  private leave(seconds: number): void {
    const { deck, ctx } = this;
    if (!deck || !ctx) return;
    this.deck = null;
    this.cut.set(deck.piece, { take: deck.take, from: deck.element.currentTime, at: this.now() });
    deck.element.onended = null;
    const { gain } = deck.gain, now = ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0, now, seconds / 4);
    setTimeout(() => this.clear(deck), seconds * 1000);
  }

  private clear({ element, source, gain }: Deck): void {
    element.onended = element.onerror = null;
    element.pause();
    // (an element with no source lets go of what it has loaded)
    element.removeAttribute('src');
    element.load();
    source.disconnect();
    gain.disconnect();
  }
}

export const music = new Music();
exposeDebug('__kkmusic', music);
