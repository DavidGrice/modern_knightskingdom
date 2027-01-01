// The new voices, said aloud: who speaks with which (voiceOf), and the one way a line of theirs goes out (say). They share the voice
// channel with everybody else's (audio.playVoice), so nobody talks over anybody; what somebody says in passing waits for no one and is
// let go while another speaks. Everybody keeps their own voice: one of six by who they are, a little higher or lower than the next
// one's. Nobody says the same thing twice in a row, nor what somebody else has just said (pickLine). The option 'Voices in passing'
// silences them all. Their words are on the screen as they speak (subtitles.ts), but where a talk shows them already.
//
// Their recordings are no part of the repository, and the game does without them: where one is missing, or none is there at all, `or`
// does what the game did before there were any, a grunt or words alone (docs/rules/voices.md).
import { audio } from '@/lib/audio';
import type { FolkVoice } from '@/lib/audioCatalog';
import { exposeDebug } from '@/lib/debugHooks';
import { hashId, pick } from '@/lib/rng';
import { bark, newVoices, type BarkEvent, type BarkOptions } from './barks';
import { lineOf, linesOf, voiceNamed, wordsOfLine, type VoiceId } from './data/voiceLines';
import { NAMES_OF_WOMEN } from './data/villagerLooks';
import { callOut, subtitleAs } from './subtitles';
import type { FigureLook } from './types';

export interface Speaker { id: string; name: string; voice: VoiceId; pitch: number }
interface Spot { x: number; z: number }

const FOLK = {
  men: ['man_young', 'man_grown', 'man_old'], women: ['woman_young', 'woman_grown', 'woman_old'],
} as const satisfies Record<string, readonly VoiceId[]>;
/** how far apart two who have one voice can be: so much higher or lower than it was recorded */
const APART = 0.07;
const pitchOf = (id: string): number => 1 + APART * ((((hashId(`${id} pitch`) % 101) + 101) % 101) / 50 - 1);

/** Somebody of the folk, who has the same voice for good: by who they are, or the one that has recorded a line of their own. */
export function speaker(id: string, name: string, woman: boolean): Speaker {
  const own = voiceNamed(name), among = FOLK[woman ? 'women' : 'men'];
  return { id, name, voice: own ?? among[hashId(id) % among.length], pitch: own ? 1 : pitchOf(id) };
}
export const villagerSpeaks = ({ id, name }: { id: string; name: string }): Speaker => speaker(id, name, NAMES_OF_WOMEN.has(name));

/** whether a figure is a woman's, by the head it wears */
const isWoman = ({ headDonor }: Pick<FigureLook, 'headDonor'>): boolean => /queenleonora|princessstorm/.test(headDonor);
/** somebody who has no number of their own: on the road, at a feast, in a house */
export const folkSpeaks = (name: string, look: Pick<FigureLook, 'headDonor'>): Speaker => speaker(name, name, isWoman(look));
export const captainSpeaks = (called: string, look: Pick<FigureLook, 'headDonor'>): Speaker => (
  { id: called, name: called, voice: isWoman(look) ? 'captain_woman' : 'captain_man', pitch: pitchOf(called) }
);
export const TAM_SPEAKS: Speaker = { id: 'tam', name: 'Tam', voice: 'tam', pitch: 1 };
export const TRADER_SPEAKS: Speaker = { id: 'trader', name: 'The merchant', voice: 'trader', pitch: 1 };
/** a raider; with no number, one of the band, whom nobody sees as he shouts */
export const raiderSpeaks = (n?: number): Speaker => (
  n === undefined ? { id: 'raiders', name: 'Raider', voice: pick(['raider_man', 'raider_woman']), pitch: 1 }
    : { id: `raider ${n}`, name: 'Raider', voice: 'raider_man', pitch: pitchOf(`raider ${n}`) }
);

/** how loud they are, and how quiet it may be where the player stands before nothing is said at all */
const LOUD = 0.9, FAINT = 0.15;
/** after so many that were not there, and none that was, no more are asked for: the recordings are not installed */
const GIVE_UP = 3;
let heard = false, missed = 0;
/** whether the recordings are there, as far as anybody has heard yet */
export const areThere = (): boolean => heard;
export const areSilent = (): boolean => audio.barksMuted || (!heard && missed >= GIVE_UP);

/** what each has said last, and what anybody has */
const last = new Map<string, string>();
let latest = '';

/** One of these lines, if the voice has recorded any of them: not the one they said last, nor the words last heard from anybody,
 *  while there is another. */
export function pickLine({ id, voice }: Speaker, lines: readonly string[], rnd: () => number = Math.random): string | null {
  const has = lines.filter((line) => wordsOfLine(voice, line)), fresh = has.filter((line) => line !== last.get(id) && wordsOfLine(voice, line) !== latest);
  const from = fresh.length ? fresh : has;
  return from.length ? from[Math.floor(rnd() * from.length)] : null;
}

export interface Saying {
  /** where they stand: from there it is heard, and only so far */
  at?: Spot | null;
  /** what the screen shows, if it is more than what is said; null: nothing, for it is to be read already */
  words?: string | null;
  /** it cuts short whatever is being said: an answer to the player, or a last word */
  cuts?: boolean;
  /** once it has been said to its end */
  then?: () => void;
  /** what happens in its place where it cannot be heard: no such recording, or voices switched off */
  or?: () => void;
}

/** Says it, and tells whether it does: not while somebody else speaks, nor too far off. (That its recording is missing shows only
 *  once it has been asked for; then `or` comes a moment later.) */
export function say(who: Speaker, line: string | null, { at, words, cuts, then, or }: Saying = {}): boolean {
  const recorded = line && wordsOfLine(who.voice, line);
  if (!recorded || areSilent()) { or?.(); return false; }
  if (!cuts && audio.speaking) return false;
  const loud = at ? audio.loudAt(at.x, at.z) : 1;
  if (loud < FAINT) { or?.(); return false; }
  const name: FolkVoice = `voices/${who.voice}/${line}`;
  last.set(who.id, line);
  latest = recorded;
  subtitleAs(name, words === null ? null : { speaker: who.name, text: words ?? recorded });
  audio.playVoice(name, LOUD * loud, then, () => { heard = true; }, () => { if (!audio.barksMuted) missed++; or?.(); }, false,
    { pitch: who.pitch, pan: at ? audio.panOf(at.x, at.z) : 0 });
  return true;
}

/** Calls out what is read on the screen (subtitles.ts), aloud as far as they are recorded in their voice. */
export function callAs(who: Speaker, words: string, o: Omit<Saying, 'words'> = {}): void {
  say(who, lineOf(who.voice, words), { ...o, words, or: () => { callOut(who.name, words); o.or?.(); } });
}

/** whether as many seconds have gone by since it was last so, by the game's clock; if they have, they count anew from now */
const lastAt = new Map<string, number>();
export function isTime(what: string, seconds: number, now: number): boolean {
  if (now - (lastAt.get(what) ?? -Infinity) < seconds) return false;
  lastAt.set(what, now);
  return true;
}

/** who of the defenders answers an order (villageVoices.ts) */
export const atHand = { guard: (): { who: Speaker; at: Spot } | null => null };

// What the bank's voices grunted for the raiders and the defenders (barks.ts) is said in words now, under the same rules of how often;
// and where it cannot be, they grunt as before.
newVoices.say = (event, o, grunt) => {
  let grunted = false;
  return inWords(event, o, () => { grunted = true; grunt(); }) || grunted;
};
function inWords(event: BarkEvent, { at, line, by }: BarkOptions, or: () => void): boolean {
  switch (event) {
    case 'raiderStruck': return say(raiderSpeaks(by?.n), 'struck', { at, or });
    case 'raiderFalls':
      if (line !== 'random_raider') return false;
      return by?.captain ? say(captainSpeaks(by.captain.name, by.captain.look), 'falls', { at, cuts: true, or }) : say(raiderSpeaks(by?.n), 'falls', { at, or });
    case 'orderHeard': {
      const guard = atHand.guard();
      return !!guard && say(guard.who, 'guard_order', { at: guard.at, or });
    }
    case 'defenderDown': return !!by?.guard && say(villagerSpeaks(by.guard), 'guard_down', { at, or });
    default: return false;
  }
}

/** The band that comes, after whatever its captain has called out. */
export const bandShouts = (): void => { say(raiderSpeaks(), 'come'); };
/** A raid comes under a captain: what they call out, and then the band. Without the recordings the pack hails as it always has, and what
 *  the captain has to say is read. */
export function captainCallsOut(called: string, look: Pick<FigureLook, 'headDonor'>, words: string): void {
  callAs(captainSpeaks(called, look), words, { cuts: true, then: bandShouts, or: () => bark('raidersCome') });
}

/** test hook: nobody has said anything, and the recordings are there or not known of */
export function resetVoices(there = false): void {
  last.clear();
  lastAt.clear();
  latest = '';
  heard = there;
  missed = 0;
}

// test hook (window.__kkvoices): hear('man_old', 'hello_day') says a line at once
exposeDebug('__kkvoices', { hear: (voice: VoiceId, line: string) => say({ id: voice, name: voice, voice, pitch: 1 }, line, { cuts: true }), linesOf, areThere });
