// G-09 · the subtitles: driven by the voice channel (audio.voiceListener) — a line it starts that has words shows
// its speaker and its words, for as long as it is spoken (a pause stops both) and HOLD seconds more to finish reading,
// until a later line or a stop takes it down. The words are the manifest's transcripts: the five challenge lines given to barks
// (barks.ts's BARK_LINES), the court's lore lines (their cast entries' text, checked against the transcripts by
// loreTranscripts.test.ts) and (G-12a) the campaign's lines, by the speaker of their step (data/campaign.ts). A sound with no words — a greeting, a grunt, a random or collision line — shows nothing:
// no subtitle is made up for it. Drawn by components/hud/Subtitles.tsx.
import { create } from 'zustand';
import { audio } from '@/lib/audio';
import { NPCS } from './data/npcs';
import { BARK_LINES } from './barks';
import { campaignSubtitles } from './data/campaign';

export interface Subtitle {
  speaker: string;
  text: string;
}

/** seconds a subtitle stays up after its line has been spoken */
export const HOLD = 0.8;

const SUBTITLES = new Map<string, Subtitle>([
  ...Object.entries(BARK_LINES),
  ...NPCS.flatMap((n) => (n.loreLines ?? []).map((l): [string, Subtitle] => [l.sound, { speaker: n.name, text: l.text }])),
  ...campaignSubtitles(),
]);

/** What a line of the new voices shows, set as it is about to be said (voices.ts): the same recording speaks for more than one
 *  person. Null where its words stand before the player already, as in a talk. */
const said = new Map<string, Subtitle | null>();
export function subtitleAs(name: string, words: Subtitle | null): void { said.set(name, words); }

/** the subtitle a voice line shows, or null for a sound with no words */
export function subtitleOf(name: string): Subtitle | null {
  return SUBTITLES.get(name) ?? said.get(name) ?? null;
}

export const useSubtitle = create<{ line: Subtitle | null }>(() => ({ line: null }));

let down: ReturnType<typeof setTimeout> | null = null;

/** a line the voice channel started, the end of it ('said'), or a stop (null) */
export function showVoice(v: { name: string } | 'said' | null): void {
  if (down) clearTimeout(down);
  down = v === 'said' ? setTimeout(() => useSubtitle.setState({ line: null }), HOLD * 1000) : null;
  if (v !== 'said') useSubtitle.setState({ line: v ? subtitleOf(v.name) : null });
}

/** seconds it takes to read a line nobody speaks aloud: so many for any, and one for so many letters */
const GLANCE = 1.6, LETTERS_A_SECOND = 15;

/** What somebody calls out for whom the original has no voice: read as a spoken line is, for as long as reading it takes.
 *  A spoken line goes before it. */
export function callOut(speaker: string, text: string): void {
  if (audio.speaking) return;
  if (down) clearTimeout(down);
  useSubtitle.setState({ line: { speaker, text } });
  down = setTimeout(() => useSubtitle.setState({ line: null }), (GLANCE + text.length / LETTERS_A_SECOND) * 1000);
}

audio.voiceListener = showVoice;
