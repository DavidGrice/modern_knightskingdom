'use client';
// The words of whoever is speaking (game/subtitles.ts). What holds them is in the page with or without any, so that a screen
// reader hears each line as it comes.
import { useSubtitle } from '@/game/subtitles';

export default function Subtitles() {
  const line = useSubtitle((s) => s.line);
  return <div className="hud-line" role="status" aria-live="polite">{line && <p className="ui-said"><b>{line.speaker}</b> {line.text}</p>}</div>;
}
