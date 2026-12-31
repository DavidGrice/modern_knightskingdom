'use client';
// The two windows in which things are made. The one of the row (key C) has all there is to make, station by station, wherever
// one is; the other opens where one uses a workbench or a campfire, and has only what is made there. (The forge has one of its
// own: hud/forge/.)
import { useState } from 'react';
import { Button, Setting, Tabs, type Tab } from '@/components/ui/kit';
import { STATION_LABELS } from '@/game/data/recipes';
import { useGameStore } from '@/game/store/gameStore';
import type { Recipe } from '@/game/types';
import { SET_PLANS, setStepCount } from '@/lib/setBuild';
import { capital, theName } from '@/lib/words';
import GameWindow from '../GameWindow';
import Making from './Making';

type Station = Recipe['station'];
const TABS: readonly Tab<Station>[] = [
  { id: 'hand', name: STATION_LABELS.hand, mark: 'hand' },
  { id: 'workbench', name: STATION_LABELS.workbench, mark: 'bench' },
  { id: 'forge', name: STATION_LABELS.forge, mark: 'iron' },
  { id: 'campfire', name: STATION_LABELS.campfire, mark: 'flame' },
];

export default function CraftingWindow() {
  // (it opens where one stands)
  const [page, setPage] = useState<Station>(() => TABS.find(({ id }) => useGameStore.getState().nearStations.includes(id as never))?.id ?? 'hand');
  return (
    <GameWindow title="Crafting" page={STATION_LABELS[page]} className="game-still" tabs={<Tabs label="Crafting" tabs={TABS} on={page} onPick={setPage} />}>
      <Making key={page} station={page} />
    </GameWindow>
  );
}

export function StationWindow({ station }: { station: 'workbench' | 'campfire' }) {
  const setPanel = useGameStore((s) => s.setPanel);
  return (
    <GameWindow title={STATION_LABELS[station]} className="game-still">
      <Making key={station} station={station} first={station === 'workbench' && <Workshop />} more={<Button kind="quiet" className="cr-more" mark="hammer" onClick={() => setPanel('crafting')}>All that can be made</Button>} />
    </GameWindow>
  );
}

/** the way to the sets that are built at the same bench (pieces/WorkshopWindow.tsx), whether one lies on it or not */
function Workshop() {
  const setPanel = useGameStore((s) => s.setPanel), bench = useGameStore((s) => s.workshop);
  const hint = bench ? `${capital(theName(SET_PLANS[bench.setNum]?.name ?? 'set'))} lies on the bench, ${bench.step} of ${setStepCount(bench.setNum)} pieces in place.` : 'Build a set piece by piece, and its parts are yours to build with.';
  return <Setting name="The workshop" hint={hint}><Button mark="bench" aria-label="Open the workshop" onClick={() => setPanel('workshop')}>Open it</Button></Setting>;
}
