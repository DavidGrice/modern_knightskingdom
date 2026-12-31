'use client';
// The window of the roster (key N): everybody who lives with the player, Tam among them, what each of them does and has, and
// the Armory that they are armed from.
import { useState } from 'react';
import { PortraitFactory } from '@/components/character/VillagerPortrait';
import { Tabs, type Tab } from '@/components/ui/kit';
import GameWindow from '../GameWindow';
import ArmoryTab from './ArmoryTab';
import PeopleTab from './PeopleTab';

const PAGES = { people: PeopleTab, armory: ArmoryTab };
type PageId = keyof typeof PAGES;
const TABS: readonly Tab<PageId>[] = [
  { id: 'people', name: 'People', mark: 'people' },
  { id: 'armory', name: 'Armory', mark: 'shield' },
];

export default function RosterWindow() {
  const [page, setPage] = useState<PageId>('people'), Page = PAGES[page];
  return (
    <>
      <PortraitFactory />
      <GameWindow title="Roster" page={TABS.find(({ id }) => id === page)!.name} className={page === 'people' ? 'game-still' : undefined} tabs={<Tabs label="Roster" tabs={TABS} on={page} onPick={setPage} />}>
        <Page />
      </GameWindow>
    </>
  );
}
