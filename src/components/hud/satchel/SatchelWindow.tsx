'use client';
// The window of the satchel (key I): what one carries, what one has in hand and wears, and what to press for what.
import { useState } from 'react';
import { Tabs, type Tab } from '@/components/ui/kit';
import GameWindow from '../GameWindow';
import ControlsTab from './ControlsTab';
import GearTab from './GearTab';
import GoodsTab from './GoodsTab';

const PAGES = { goods: GoodsTab, gear: GearTab, controls: ControlsTab };
type PageId = keyof typeof PAGES;
const TABS: readonly Tab<PageId>[] = [
  { id: 'goods', name: 'Goods', mark: 'sack' },
  { id: 'gear', name: 'Gear', mark: 'swords' },
  { id: 'controls', name: 'Controls', mark: 'key' },
];

export default function SatchelWindow() {
  const [page, setPage] = useState<PageId>('goods'), Page = PAGES[page];
  return (
    <GameWindow title="Satchel" page={TABS.find(({ id }) => id === page)!.name} className={page === 'controls' ? undefined : 'game-still'} tabs={<Tabs label="Satchel" tabs={TABS} on={page} onPick={setPage} />}>
      <Page />
    </GameWindow>
  );
}
