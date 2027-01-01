'use client';
// Tiny audio manager for the extracted Knights' Kingdom WAV bank.
// The original engine pitch-shifted its 8-bit samples for variety; we do the same.
import { playerState } from '@/game/playerState';
import { pick } from '@/lib/rng';
import { exposeDebug } from '@/lib/debugHooks';
import { SOUNDS, isBark, soundUrl, type BarkLine, type ChallengeLine, type FolkVoice, type SoundName, type VoiceName } from './audioCatalog';
import { BELL_LASTS, bellWave } from './bell';
import { ambiencePool, type AmbienceBiome } from './ambience';
export type { BarkLine, SoundName, VoiceName } from './audioCatalog';

/** how many sounds loaded on demand stay decoded (the least recently used goes first) */
const ON_DEMAND_KEEP = 16;
/** how many of the latest sounds started the play log keeps */
const PLAY_LOG = 100;
/** the sounds preload() fetches, which stay decoded for good */
const EAGER: ReadonlySet<string> = new Set(SOUNDS);
/** metres from the player at which a sound played where it happens (playAt) has faded to nothing */
const AT_SILENT = 70;
/** ...and the bell of a chapel; how many samples a second its sound has */
const BELL_CARRIES = 260, BELL_RATE = 22050;
/** how far to one side a sound beside the player is put: never wholly in one ear */
const PAN = 0.7;
/** the loops that are the world's own, and follow the Ambience slider (the others, hoofbeats, follow Effects) */
const AMBIENT_LOOPS: ReadonlySet<string> = new Set(['rain', 'flame']);
/** the Ambience slider's middle, where it starts, is as loud as the weather and the birds were while they followed
 *  Effects, before the slider did anything */
const AMBIENCE_GAIN = 1.8;

/** how high somebody's voice is (1: as recorded), and on which side of the player they are (-1 to 1) */
export interface VoiceTone { pitch?: number; pan?: number }

class AudioManager {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  /** Wave 66 · the sounds loaded on demand (load()), least recently used first */
  private onDemand = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  /** G-09 · the sounds the server has said are not there (404): asked for once a session, not on every play */
  private missing = new Set<string>();
  /** Wave 66 · every sound started, oldest first (the latest PLAY_LOG) — for probes, through window.__kkaudio */
  played: { name: string; at: number }[] = [];
  private master: GainNode | null = null;
  private ambientTimer: ReturnType<typeof setTimeout> | null = null;
  volume = 0.8;
  sfxVolume = 0.9;
  ambienceVolume = 0.5;
  /** the world stands still (hold) */
  private held = false;
  /** "Voices in passing" are off (Options, Sound): the ambient barks (audioCatalog's isBark) are not played */
  barksMuted = false;

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      // (the sliders were set before there was anything to set: the first sound makes it)
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      if (this.held) this.ctx.suspend().catch(() => {});
    }
    if (this.ctx.state === 'suspended' && !this.held) this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  /** The world stands still (GameScreen.tsx says when): every sound stops where it is, to go on from there, and what
   *  would have sounded meanwhile does not, but for a voice line: that is said after. */
  hold(on: boolean) {
    if (this.held === on) return;
    this.held = on;
    if (this.ctx) (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  /** G-09 · through load(), so that a preloaded sound asked for before its preload is in waits for that fetch rather
   *  than making its own (ROADMAP.md, "a preloaded voice line asked for before the preload ends is fetched twice") */
  async preload() {
    if (!this.ensureCtx()) return;
    await Promise.all(SOUNDS.map((name) => this.load(name)));
  }

  private async fetchBuffer(ctx: AudioContext, name: string): Promise<AudioBuffer> {
    const res = await fetch(soundUrl(name));
    if (res.status === 404) this.missing.add(name);
    if (!res.ok) throw new Error(`${res.status} ${name}`);
    return ctx.decodeAudioData(await res.arrayBuffer());
  }

  /** Wave 66 · a sound that is not preloaded — a voice line, a rare sample of the bank — fetched and decoded the first
   *  time it is asked for, and kept while it is among the last ON_DEMAND_KEEP used. Null when it cannot be had (no
   *  audio, or no such file: CI and a fresh worktree have no assets); it never throws. A preloaded sound comes back at
   *  once. G-09 · a preloaded sound it fetches is kept with the preloaded (preload() goes through here too); a sound
   *  the server said is not there is not asked for again (a failed fetch is: it may come back). */
  load(name: string): Promise<AudioBuffer | null> {
    const ctx = this.ensureCtx();
    if (!ctx || this.missing.has(name)) return Promise.resolve(null);
    const buf = this.loaded(name);
    if (buf) return Promise.resolve(buf);
    let p = this.loading.get(name);
    if (!p) {
      p = this.fetchBuffer(ctx, name).then(
        (b) => {
          this.loading.delete(name);
          if (EAGER.has(name)) {
            this.buffers.set(name, b);
            return b;
          }
          this.onDemand.set(name, b);
          if (this.onDemand.size > ON_DEMAND_KEEP) this.onDemand.delete(this.onDemand.keys().next().value!);
          return b;
        },
        () => {
          this.loading.delete(name);
          return null;
        },
      );
      this.loading.set(name, p);
    }
    return p;
  }

  /** a sound already decoded — preloaded, or loaded on demand, which then counts as the latest used */
  private loaded(name: string): AudioBuffer | undefined {
    const buf = this.onDemand.get(name);
    if (!buf) return this.buffers.get(name);
    this.onDemand.delete(name);
    this.onDemand.set(name, buf);
    return buf;
  }

  setVolumes(master: number, sfx: number, ambience: number) {
    this.volume = master;
    this.sfxVolume = sfx;
    this.ambienceVolume = ambience;
    if (this.master) this.master.gain.value = master;
    for (const [name, l] of this.loops) l.gain.gain.value = this.loopGain(name, l.volume);
  }

  play(name: SoundName, volume = 1, detune = true, pan = 0): AudioBufferSourceNode | null {
    const ctx = this.ensureCtx();
    if (!ctx || this.held) return null;
    const buf = this.buffers.get(name);
    return buf ? this.start(ctx, name, buf, volume * this.sfxVolume, detune, pan) : null;
  }

  /** Wave 66 · plays a sound that is not preloaded once load() has it (at once if it already has); nothing if it
   *  cannot be had */
  playOnDemand(name: string, volume = 1, pan = 0) {
    if (this.barksMuted && isBark(name)) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const sound = (b: AudioBuffer | null) => {
      if (b && !this.held) this.start(ctx, name, b, volume * this.sfxVolume, true, pan);
    };
    const buf = this.loaded(name);
    if (buf) sound(buf);
    else void this.load(name).then(sound);
  }

  /** `detune`: a little higher or lower each time; or a number, how high it is for good (somebody's own voice) */
  private start(ctx: AudioContext, name: string, buf: AudioBuffer, level: number, detune: boolean | number, pan = 0) {
    if (!this.master) return null;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (detune) src.playbackRate.value = detune === true ? 0.92 + Math.random() * 0.16 : detune;
    const gain = ctx.createGain();
    gain.gain.value = level;
    const side = this.panner(ctx, pan);
    if (side) src.connect(gain).connect(side).connect(this.master);
    else src.connect(gain).connect(this.master);
    src.start();
    this.logPlayed(name);
    return src;
  }

  /** what puts a sound to one side (null for one straight ahead, and in a browser without them) */
  private panner(ctx: AudioContext, pan: number): StereoPannerNode | null {
    if (!pan || !ctx.createStereoPanner) return null;
    const node = ctx.createStereoPanner();
    node.pan.value = pan;
    return node;
  }

  /** which side of the player a place lies on, for its sounds: -1 hard left to 1 hard right, 0 ahead or behind */
  panOf(x: number, z: number): number {
    const dx = x - playerState.x, dz = z - playerState.z, d = Math.hypot(dx, dz);
    // (facing yaw, the right hand is toward (cos, -sin); what is at the player's feet is on no side)
    return d < 1 ? 0 : (PAN * (dx * Math.cos(playerState.yaw) - dz * Math.sin(playerState.yaw))) / d;
  }

  private logPlayed(name: string) {
    this.played.push({ name, at: performance.now() });
    if (this.played.length > PLAY_LOG) this.played.shift();
  }

  /** Positional one-shot (Phase 23), heard from the side it is on: full volume within 14 units of the
   *  player, fading to silence by 70 — a mob dying at the homestead is
   *  inaudible from another realm (instances sit thousands of units apart,
   *  so this also serves as the cross-instance mute). G-09 · a voice of the bank that is not preloaded (a raider's,
   *  a defender's) is loaded first; an ambient bark is silent under 'mute barks'. G-13 · and the bank's snd067, the
   *  bomb ticking on Cedric's attack tower as it rolls (on demand too). */
  playAt(name: SoundName | BarkLine | 'ticking_bomb' | 'prison_door', x: number, z: number, volume = 1) {
    if (this.barksMuted && isBark(name)) return;
    const fade = this.loudAt(x, z);
    if (!fade) return;
    if (EAGER.has(name)) this.play(name as SoundName, volume * fade, true, this.panOf(x, z));
    else this.playOnDemand(name, volume * fade, this.panOf(x, z));
  }

  /** how loud what sounds at (x, z) is for the player, 0 to 1 */
  loudAt(x: number, z: number): number {
    const FULL = 14;
    return Math.max(0, Math.min(1, 1 - (Math.hypot(x - playerState.x, z - playerState.z) - FULL) / (AT_SILENT - FULL)));
  }

  private bell: AudioBuffer | null = null;
  /** The bell of a chapel that stands at (x, z), which is heard much farther off than anything else: over the whole homestead. */
  ringBell(x: number, z: number) {
    const ctx = this.ensureCtx(), fade = 1 - Math.hypot(x - playerState.x, z - playerState.z) / BELL_CARRIES;
    if (!ctx || this.held || fade <= 0) return;
    if (!this.bell) {
      this.bell = ctx.createBuffer(1, Math.ceil(BELL_LASTS * BELL_RATE), BELL_RATE);
      this.bell.copyToChannel(bellWave(BELL_RATE), 0);
    }
    this.start(ctx, 'bell', this.bell, 0.45 * Math.min(1, 1.2 * fade) * this.sfxVolume, false, this.panOf(x, z));
  }

  /** G-09 · whether a sound played at (x, z) would be heard at all (playAt's reach): a bark out of hearing spends
   *  nothing (barks.ts) */
  audible(x: number, z: number): boolean {
    return Math.hypot(x - playerState.x, z - playerState.z) < AT_SILENT;
  }

  // ---- exclusive voice channel (Phase 23) ----
  // Voiced NPC lines share one channel: starting a new line (or advancing
  // dialogue with Next) stops whatever line is still playing, so barks never
  // overlap each other. Wave 66: a line that is not preloaded (every lore line) is loaded first, and spoken only if
  // no later line or stop has come in meanwhile — a quick Next or close is never overtaken by a slow load.
  // G-09: an ambient bark (audioCatalog's isBark) under 'mute barks' is not asked for at all, and stops nothing.
  private voiceSrc: AudioBufferSourceNode | null = null;
  /** how many lines have been asked for or stopped: each takes its number */
  private voiceCalls = 0;
  /** G-09 · the number of the line being loaded to be spoken (-1: none) — it counts as speaking meanwhile */
  private voiceLoading = -1;
  /** G-09 · the name of the line last asked for on the voice channel (voiceLine) */
  private voiceName: string | null = null;
  /** G-09 · told of each line the voice channel starts, and of its end: spoken through ('said') or cut short (null) —
   *  the subtitles (game/subtitles.ts) */
  voiceListener: ((line: { name: string } | 'said' | null) => void) | null = null;

  /** G-09 · `onEnd` is called once the line has been spoken to its end — not when a later line or a stop cuts it, nor
   *  when it cannot be had: what a sequence (barks.ts's camp introduction) goes on from; `onStart` once it begins to
   *  be spoken (what barks.ts's record of the lines heard waits for). G-12a · `onFail` when it cannot be had — no
   *  audio, no such file, or an ambient bark under 'mute barks' — but not when a later line or a stop comes in while it
   *  loads: a line overtaken so may be asked for again (game/campaign.ts), one that failed would fail again. G-14b ·
   *  `anyway`: a bark's line said as the campaign's own, which 'mute barks' does not silence. `how`: how high the voice
   *  is, and from which side it comes (game/voices.ts). */
  playVoice(
    name: SoundName | VoiceName | BarkLine | ChallengeLine | FolkVoice, volume = 1, onEnd?: () => void, onStart?: () => void,
    onFail?: () => void, anyway = false, how?: VoiceTone,
  ) {
    if (this.barksMuted && !anyway && isBark(name)) {
      onFail?.();
      return;
    }
    this.stopVoice();
    this.voiceName = name;
    const ctx = this.ensureCtx();
    if (!ctx) {
      onFail?.();
      return;
    }
    const buf = this.loaded(name);
    if (buf) {
      this.speak(ctx, name, buf, volume, onEnd, onStart, onFail, how);
      return;
    }
    const call = this.voiceCalls;
    this.voiceLoading = call;
    void this.load(name).then((b) => {
      if (this.voiceLoading === call) this.voiceLoading = -1;
      if (call !== this.voiceCalls) return;
      if (b) this.speak(ctx, name, b, volume, onEnd, onStart, onFail, how);
      else onFail?.();
    });
  }

  private speak(
    ctx: AudioContext, name: string, buf: AudioBuffer, volume: number, onEnd?: () => void, onStart?: () => void,
    onFail?: () => void, how?: VoiceTone,
  ) {
    const src = this.start(ctx, name, buf, volume * this.sfxVolume, how?.pitch ?? false, how?.pan);
    this.voiceSrc = src;
    if (!src) {
      onFail?.();
      return;
    }
    src.onended = () => {
      if (this.voiceSrc !== src) return;
      this.voiceSrc = null;
      this.voiceListener?.('said');
      onEnd?.();
    };
    onStart?.();
    this.voiceListener?.({ name });
  }

  /** G-09 · whether a voice line is being spoken now, or loaded to be spoken (no later line or stop has come since):
   *  what a court mutter waits on (courtBarks.ts) */
  get speaking(): boolean {
    return !!this.voiceSrc || this.voiceLoading === this.voiceCalls;
  }

  /** G-09 · the line the voice channel is speaking, or loading to speak (null while it is quiet): whose it is, for a
   *  last word that cuts its speaker's own (barks.ts) */
  get voiceLine(): string | null {
    return this.speaking ? this.voiceName : null;
  }

  stopVoice() {
    this.voiceCalls++;
    try { this.voiceSrc?.stop(); } catch {}
    this.voiceSrc = null;
    this.voiceListener?.(null);
  }

  /** day: birds and breezes · night: owls and wind */
  nightMode = false;

  /** Wave 29 · the biome the ambience loop plays for (ambience.ts's ambiencePool says what each one draws). Re-read
   *  fresh each loop iteration, same live pattern as `nightMode` above (set once per frame by DayNight.tsx off
   *  `st.destination`, not baked in when the loop started) — a destination change mid-ambience picks up the new pool
   *  on its very next beat rather than waiting for a restart. */
  ambienceBiome: AmbienceBiome = 'meadow';

  startAmbience() {
    this.stopAmbience();
    const loop = () => {
      const pool = ambiencePool(this.ambienceBiome, this.nightMode);
      const name = pool && pick(pool);
      const ctx = name && !this.held ? this.ensureCtx() : null;
      const buf = name && this.buffers.get(name);
      if (ctx && buf) this.start(ctx, name, buf, 0.35 * AMBIENCE_GAIN * this.ambienceVolume, true);
      this.ambientTimer = setTimeout(loop, 4000 + Math.random() * 7000);
    };
    this.ambientTimer = setTimeout(loop, 1500);
  }

  // ---- persistent loops (rain etc.) ----
  private loops = new Map<string, { src: AudioBufferSourceNode; gain: GainNode; side: StereoPannerNode | null; volume: number }>();

  private loopGain(name: string, volume: number): number {
    return volume * (AMBIENT_LOOPS.has(name) ? AMBIENCE_GAIN * this.ambienceVolume : this.sfxVolume);
  }

  setLoop(name: SoundName, volume: number, pan = 0) {
    const ctx = this.ensureCtx();
    if (!ctx || !this.master) return;
    const existing = this.loops.get(name);
    if (volume <= 0.001) {
      if (existing) {
        existing.src.stop();
        this.loops.delete(name);
      }
      return;
    }
    if (existing) {
      existing.volume = volume;
      existing.gain.gain.value = this.loopGain(name, volume);
      if (existing.side) existing.side.pan.value = pan;
      return;
    }
    const buf = this.buffers.get(name);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = this.loopGain(name, volume);
    // (a loop has its panner from the start: it may come to be on one side)
    const side = ctx.createStereoPanner?.() ?? null;
    if (side) {
      side.pan.value = pan;
      src.connect(gain).connect(side).connect(this.master);
    } else src.connect(gain).connect(this.master);
    src.start();
    this.logPlayed(name);
    this.loops.set(name, { src, gain, side, volume });
  }

  stopAllLoops() {
    for (const [, l] of this.loops) l.src.stop();
    this.loops.clear();
  }

  stopAmbience() {
    if (this.ambientTimer) clearTimeout(this.ambientTimer);
    this.ambientTimer = null;
  }
}

export const audio = new AudioManager();
// test hook, same convention as window.__kk / __kkp / __kkenv
exposeDebug('__kkaudio', audio);
