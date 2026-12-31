'use client';
// The window of the abilities (key K): the shield that one lays with plates to wake one's talents, the floor of the great hall
// that one's skills lay, the pictures that one fills for the kingdom, and what else one is good at. The rules of the first three: docs/rules/mosaic.md.
import { useState } from 'react';
import { Tabs, type Tab } from '@/components/ui/kit';
import { useGameStore } from '@/game/store/gameStore';
import GameWindow from '../GameWindow';
import FloorTab from './FloorTab';
import PicturesTab from './PicturesTab';
import ShieldTab from './ShieldTab';
import StrengthsTab from './StrengthsTab';
import { useSteps } from './useSteps';

const PAGES = { shield: ShieldTab, floor: FloorTab, pictures: PicturesTab, strengths: StrengthsTab };
type PageId = keyof typeof PAGES;
const TABS: readonly Tab<PageId>[] = [
  { id: 'shield', name: 'Shield', mark: 'shield' },
  { id: 'floor', name: 'Floor', mark: 'sun' },
  { id: 'pictures', name: 'Pictures', mark: 'palette' },
  { id: 'strengths', name: 'Strengths', mark: 'crown' },
];

/** the page it opens on: that of what the player stands before in the great hall, if they do */
const firstPage = (): PageId => { const { lookedAt } = useGameStore.getState(); return lookedAt && lookedAt !== 'shield' ? 'pictures' : 'shield'; };

export default function AbilitiesWindow() {
  const [page, setPage] = useState<PageId>(firstPage), Page = PAGES[page], steps = useSteps();
  return (
    <GameWindow title="Abilities" page={TABS.find(({ id }) => id === page)!.name} className={page === 'strengths' ? undefined : 'game-still'} tabs={<Tabs label="Abilities" tabs={TABS} on={page} onPick={setPage} />}>
      <Page steps={steps} />
    </GameWindow>
  );
}
