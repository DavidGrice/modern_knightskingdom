'use client';
// The window of the quests (key J): the story of the realm, quest by quest, and the errands that people have for one, wherever
// they live. One reads here what there is and what comes of it, and chooses which of two the card on the screen follows.
import { useState } from 'react';
import { Tabs, type Tab } from '@/components/ui/kit';
import { useGameStore } from '@/game/store/gameStore';
import GameWindow from '../GameWindow';
import ErrandsTab from './ErrandsTab';
import StoryTab from './StoryTab';

const PAGES = { story: StoryTab, errands: ErrandsTab };
type PageId = keyof typeof PAGES;
const TABS: readonly Tab<PageId>[] = [
  { id: 'story', name: 'The story', mark: 'keep' },
  { id: 'errands', name: 'Errands', mark: 'people' },
];

export default function QuestsWindow() {
  // (it opens at what one follows)
  const [page, setPage] = useState<PageId>(() => { const { sideQuest, trackedQuest } = useGameStore.getState(); return sideQuest && trackedQuest === 'side' ? 'errands' : 'story'; }), Page = PAGES[page];
  return (
    <GameWindow title="Quests" page={TABS.find(({ id }) => id === page)!.name} className="game-still" tabs={<Tabs label="Quests" tabs={TABS} on={page} onPick={setPage} />}>
      <Page />
    </GameWindow>
  );
}
