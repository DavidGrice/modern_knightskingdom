'use client';
// The window of the lore (key L): what has happened in the realm of late, a day at a time (game/chronicle.ts), and what those of
// the court told one of themselves when one first met them, in their own words, to be heard again; the word that ravens have brought
// (game/data/ravens.ts), and how things stand in the realm (Realm.tsx).
import { useEffect, useState } from 'react';
import { Button, Card, Line, Part, Tabs, type Tab } from '@/components/ui/kit';
import { HAPPENINGS } from '@/game/data/happenings';
import { NPCS } from '@/game/data/npcs';
import { RAVENS, ravenWords, unread } from '@/game/data/ravens';
import { useGameStore } from '@/game/store/gameStore';
import type { Happening, Raven } from '@/game/types';
import { audio } from '@/lib/audio';
import GameWindow from '../GameWindow';
import Readable from '../shared/Readable';
import { TheRealm } from './Realm';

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

/** what ravens have brought, the last one first, day by day */
export function ravensByDay(ravens: readonly Raven[]): [day: number, came: Raven[]][] {
  const days = new Map<number, Raven[]>();
  for (const one of ravens.toReversed()) if (ravenWords(one)) days.set(one.day, [...(days.get(one.day) ?? []), one]);
  return [...days];
}

function Ravens() {
  const ravens = useGameStore((s) => s.ravens), readRavens = useGameStore((s) => s.readRavens);
  useEffect(() => readRavens, [readRavens]);
  const days = ravensByDay(ravens);
  if (!days.length) return <p>No raven has come yet. They bring word from your settlements, your caravans and the outlaws while you are somewhere else.</p>;
  return days.map(([day, came]) => (
    <Part key={day} title={`Day ${day + 1}`}>
      <ul className="lo-ravens">{came.map((one, i) => <Line key={i} mark={RAVENS[one.kind].mark} name={ravenWords(one)} words={one.read ? undefined : 'New'} />)}</ul>
    </Part>
  ));
}

const PAGES = { late: OfLate, ravens: Ravens, realm: TheRealm, said: WhatWasSaid };
type PageId = keyof typeof PAGES;
const TABS: readonly Tab<PageId>[] = [
  { id: 'late', name: 'Of late', mark: 'quill' },
  { id: 'ravens', name: 'Ravens', mark: 'raven' },
  { id: 'realm', name: 'The realm', mark: 'crown' },
  { id: 'said', name: 'What was said', mark: 'horn' },
];

export default function LoreWindow() {
  const isNews = useGameStore((s) => unread(s.ravens)), [page, setPage] = useState<PageId>(() => useGameStore.getState().lorePage ?? (isNews ? 'ravens' : 'late')), Page = PAGES[page];
  const tabs = TABS.map((tab) => (tab.id === 'ravens' && isNews ? { ...tab, name: `${tab.name} (${isNews})` } : tab));
  return (
    <GameWindow title="Lore" page={TABS.find(({ id }) => id === page)!.name} tabs={<Tabs label="Lore" tabs={tabs} on={page} onPick={setPage} />}>
      <Page />
    </GameWindow>
  );
}
