'use client';
// The words of whoever is speaking (game/subtitles.ts). What holds them is in the page with or without any, so that a screen
// reader hears each line as it comes.
import { NPC_BY_ID } from '@/game/data/npcs';
import { useGameStore } from '@/game/store/gameStore';
import { useSubtitle } from '@/game/subtitles';

export default function Subtitles() {
  const said = useSubtitle((s) => s.line), who = useGameStore((s) => (s.panel === 'dialogue' ? s.dialogueNpc : null));
  // (what somebody tells in the window of a talk is to be read there: hud/talk/CourtTalk.tsx)
  const line = who && NPC_BY_ID[who]?.loreLines?.some(({ text }) => text === said?.text) ? null : said;
  return <div className="hud-line" role="status" aria-live="polite">{line && <p className="ui-said"><b>{line.speaker}</b> {line.text}</p>}</div>;
}
