'use client';
// The window of the abilities (key K): the shield that one lays with plates to wake one's talents, the floor of the great hall
// that one's skills lay, and what else one is good at. The rules of the first two: docs/rules/mosaic.md.
import { useState } from 'react';
import { Tabs, type Tab } from '@/components/ui/kit';
import GameWindow from '../GameWindow';
import FloorTab from './FloorTab';
import ShieldTab from './ShieldTab';
import StrengthsTab from './StrengthsTab';
import { useSteps } from './useSteps';

const PAGES = { shield: ShieldTab, floor: FloorTab, strengths: StrengthsTab };
type PageId = keyof typeof PAGES;
const TABS: readonly Tab<PageId>[] = [
  { id: 'shield', name: 'Shield', mark: 'shield' },
  { id: 'floor', name: 'Floor', mark: 'sun' },
  { id: 'strengths', name: 'Strengths', mark: 'crown' },
];

export default function AbilitiesWindow() {
  const [page, setPage] = useState<PageId>('shield'), Page = PAGES[page], steps = useSteps();
  return (
    <GameWindow title="Abilities" page={TABS.find(({ id }) => id === page)!.name} className={page === 'strengths' ? undefined : 'game-still'} tabs={<Tabs label="Abilities" tabs={TABS} on={page} onPick={setPage} />}>
      <Page steps={steps} />
    </GameWindow>
  );
}
