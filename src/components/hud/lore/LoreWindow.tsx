'use client';
// The window of the lore (key L): what has happened in the realm of late, a day at a time (game/chronicle.ts), and what those of
// the court told one of themselves when one first met them, in their own words, to be heard again.
import { useState } from 'react';
import { Button, Card, Part, Tabs, type Tab } from '@/components/ui/kit';
import { HAPPENINGS } from '@/game/data/happenings';
import { NPCS } from '@/game/data/npcs';
import { useGameStore } from '@/game/store/gameStore';
import type { Happening } from '@/game/types';
import { audio } from '@/lib/audio';
import GameWindow from '../GameWindow';
import Readable from '../shared/Readable';

/** What happened, the last day first: its number, and what is told of it. (A save from a newer game may know of things that
 *  this one has no words for.) */
export function daysOf(chronicle: readonly Happening[]): [day: number, told: string[]][] {
  const days = new Map<number, string[]>();
  for (const h of chronicle.toReversed()) {
    const told = HAPPENINGS[h.kind]?.chronicle(h);
    if (told) days.set(h.day, [...(days.get(h.day) ?? []), told]);
  }
  return [...days];
}

function OfLate() {
  const days = daysOf(useGameStore((s) => s.chronicle));
  if (!days.length) return <p>Nothing has happened yet that anybody would write down.</p>;
  return days.map(([day, told]) => <Part key={day} title={`Day ${day + 1}`}><Readable name={`What happened on day ${day + 1}`} className="lo-day">{told.map((words, i) => <p key={i}>{words}</p>)}</Readable></Part>);
}

const TELLERS = NPCS.flatMap(({ id, name, title, portrait, loreLines }) => (loreLines?.length ? [{ id, name, title, portrait, lines: loreLines }] : []));

function WhatWasSaid() {
  const met = useGameStore((s) => s.loreSeen), heard = TELLERS.filter(({ id }) => met.includes(id));
  return (
    <>
      <p>What the people of the court said of themselves when you first met them, word for word. You have heard {heard.length} of {TELLERS.length}.</p>
      <div className="lo-tellers">
        {TELLERS.map(({ id, name, title, portrait, lines }) => (
          <Card key={id} title={name}>
            <div className="lo-teller">
              {met.includes(id) && portrait && <img src={portrait} alt="" draggable={false} onError={(e) => { e.currentTarget.hidden = true; }} />}
              <small>{title}</small>
              {met.includes(id) ? (
                <ul>
                  {lines.map(({ text, sound }) => (
                    <li key={sound}><Button mark="horn" aria-label={`Hear it: ${text}`} onClick={() => audio.playVoice(sound, 0.9)} /><q>{text}</q></li>
                  ))}
                </ul>
              ) : <p>Go and speak with {name}, and what they say is written down here.</p>}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}

const PAGES = { late: OfLate, said: WhatWasSaid };
type PageId = keyof typeof PAGES;
const TABS: readonly Tab<PageId>[] = [
  { id: 'late', name: 'Of late', mark: 'quill' },
  { id: 'said', name: 'What was said', mark: 'horn' },
];

export default function LoreWindow() {
  const [page, setPage] = useState<PageId>('late'), Page = PAGES[page];
  return (
    <GameWindow title="Lore" page={TABS.find(({ id }) => id === page)!.name} tabs={<Tabs label="Lore" tabs={TABS} on={page} onPick={setPage} />}>
      <Page />
    </GameWindow>
  );
}
