'use client';
// The window of the forge: a weapon or armor of one's own choice, made new or out of one that one has; jewels cut finer; and what else
// comes out of its fire. What can be made and what it takes is all said in game/crafting/, and made in the store.
import { useState } from 'react';
import { Tabs, type Tab } from '@/components/ui/kit';
import GameWindow from '../GameWindow';
import GoodsTab from './GoodsTab';
import JewelsTab from './JewelsTab';
import { useForging } from './useForging';
import WeaponsTab from './WeaponsTab';

const TABS = [
  { id: 'weapons', name: 'Weapons and armor', mark: 'sword' },
  { id: 'jewels', name: 'Jewels', mark: 'jewel' },
  { id: 'goods', name: 'Bars and spells', mark: 'iron' },
] as const satisfies readonly Tab<string>[];

export default function ForgeWindow() {
  // (what one is deciding on is kept here, for whoever goes to the next page for the bars that they lack)
  const [page, setPage] = useState<(typeof TABS)[number]['id']>('weapons'), forging = useForging();
  return (
    <GameWindow title="Forge" page={TABS.find(({ id }) => id === page)!.name} className={page === 'weapons' ? 'game-still' : undefined} tabs={<Tabs label="Forge" tabs={TABS} on={page} onPick={setPage} />}>
      {page === 'weapons' ? <WeaponsTab {...forging} /> : page === 'jewels' ? <JewelsTab /> : <GoodsTab />}
    </GameWindow>
  );
}
