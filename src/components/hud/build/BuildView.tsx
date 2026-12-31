'use client';
// What stands over the view from above, in which one builds: the list of what there is to build, with its tools, and beside it what is
// in hand and what one can do with that. In a small window one of the two is there at a time, so that the ground is to be seen. The
// ground itself, and where a thing would stand on it, is components/build/.
import { useRef, useState, type CSSProperties } from 'react';
import { cls, Sheet, Tabs, type Tab } from '@/components/ui/kit';
import { useMeasures } from '@/components/ui/useMeasures';
import { useGameStore } from '@/game/store/gameStore';
import { hudShape } from '../folds';
import { useTouchPlay } from '../TouchControls';
import Blueprints from './Blueprints';
import InHand from './InHand';
import Land from './Land';
import Pieces, { type Seeks } from './Pieces';
import { TakeDown, Water } from './Patches';

type Page = 'pieces' | 'blueprints' | 'down' | 'water' | 'land';
const TABS: readonly (Tab<Page> & { atHome?: true })[] = [
  { id: 'pieces', name: 'Pieces', mark: 'hammer' }, { id: 'blueprints', name: 'Blueprints', mark: 'scroll' }, { id: 'down', name: 'Take down', mark: 'axe' },
  { id: 'water', name: 'Dig', mark: 'waves', atHome: true }, { id: 'land', name: 'Land', mark: 'flag', atHome: true },
];

export default function BuildView() {
  const rem = useRef<HTMLElement>(null), measures = useMeasures(rem), touch = useTouchPlay();
  const { fold, small, shrink } = hudShape(measures.width / measures.rem, measures.height / measures.rem, touch);
  const tool = useGameStore((s) => s.buildTool), away = useGameStore((s) => !!s.destination), [page, setPage] = useState<Exclude<Page, 'down' | 'water'>>('pieces');
  const holds = useGameStore((s) => !!(s.buildSelection || s.blueprintSelection || s.movingBuilding)), marked = useGameStore((s) => !!(s.demolishRect || s.digRect));
  // (whichever tool one takes up meanwhile, the list is as one has left it)
  const [seeks, setSeeks] = useState<Seeks>({ kind: 'essentials', asked: '', only: false });
  const { setBuildTool, setBuildMode } = useGameStore.getState();
  const tabs = TABS.filter(({ atHome }) => !atHome || !away);
  // (the two tools that are drawn over the ground have a key each: whichever is in hand, its page is open)
  const at: Page = tool === 'demolish' ? 'down' : tool === 'dig' ? 'water' : tabs.some(({ id }) => id === page) ? page : 'pieces';
  const open = (id: Page) => {
    if (id !== 'down' && id !== 'water') setPage(id);
    setBuildTool(id === 'down' ? 'demolish' : id === 'water' ? 'dig' : 'build');
  };
  const drawn = at === 'down' || at === 'water', folded = small && (holds || (drawn && !marked));
  return (
    <div className={cls('ui-screen hud-layer build-view', small && 'small')} data-fold={fold} data-touch={touch || undefined} style={{ '--shrink': shrink } as CSSProperties}>
      <i ref={rem} className="ui-rem" />
      {(!small || folded) && <InHand page={at} touch={touch} small={small} />}
      {!folded && (
        <Sheet title="Build" page={tabs.find(({ id }) => id === at)!.name} tabs={<Tabs label="Build" tabs={tabs} on={at} onPick={open} />} onClose={() => setBuildMode(false)} className="build-list">
          {at === 'pieces' && <Pieces seeks={seeks} onSeek={(more) => setSeeks((was) => ({ ...was, ...more }))} />}
          {at === 'blueprints' && <Blueprints />}
          {at === 'down' && <TakeDown />}
          {at === 'water' && <Water />}
          {at === 'land' && <Land />}
        </Sheet>
      )}
    </div>
  );
}
