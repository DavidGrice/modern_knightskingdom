'use client';
// The frame of the windows one opens while one plays: a sheet over the world, which goes on behind it. It knows nothing of
// what is in it. The windows that belong together stand in a row at its foot, so that one goes from one to the next without
// closing any. How the HUD makes room for it: folds.ts, hud.css.
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { codeLabel } from '@/game/data/keybinds';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore, type PanelId } from '@/game/store/gameStore';
import { beforeShutting } from '@/game/hotkeys';
import type { MarkName } from '@/lib/marks';
import { Button, cls, Sheet } from '../ui/kit';
import { useMeasures } from '../ui/useMeasures';
import { hudShape } from './folds';
import { useTouchPlay } from './TouchControls';

/** The windows that belong together: which the store opens, what each is called, and the action whose key opens it. */
export const WINDOWS: readonly { id: PanelId; name: string; mark: MarkName; action: string }[] = [
  { id: 'inventory', name: 'Satchel', mark: 'sack', action: 'inventory' },
  { id: 'crafting', name: 'Crafting', mark: 'hammer', action: 'craft' },
  { id: 'quests', name: 'Quests', mark: 'scroll', action: 'quests' },
  { id: 'skills', name: 'Abilities', mark: 'star', action: 'skills' },
  { id: 'villagers', name: 'Roster', mark: 'people', action: 'roster' },
  { id: 'chronicle', name: 'Lore', mark: 'book', action: 'lore' },
  { id: 'map', name: 'Map', mark: 'map', action: 'minimap' },
];

/** For a window that has something to let go of first, such as a thing one holds: as long as there is a `letGo`, Escape and a
 *  gamepad's step back do that, and shut the window the next time. */
export function useLetGo(letGo: (() => void) | null): void {
  const latest = useRef(letGo), any = !!letGo;
  latest.current = letGo;
  useEffect(() => (any ? beforeShutting(() => latest.current?.()) : undefined), [any]);
}

const Small = createContext(false);
/** Whether the window that this stands in is a small one (folds.ts), for what stands elsewhere in that: how large things are is
 *  for the stylesheets to say. */
export const useSmall = (): boolean => useContext(Small);

/** A window over the world. `tabs`, `page` and `filled` are the sheet's (ui/kit/Sheet.tsx); `className` is for what the window has to say
 *  about its own inside. It takes the keyboard's focus as it opens, and gives it back. */
export default function GameWindow({ title, tabs, page, filled, className, children }: {
  title: string;
  tabs?: ReactNode;
  page?: string;
  filled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const layer = useRef<HTMLDivElement>(null), rem = useRef<HTMLElement>(null);
  const measures = useMeasures(rem), touch = useTouchPlay();
  const { small } = hudShape(measures.width / measures.rem, measures.height / measures.rem, touch);
  const setPanel = useGameStore((s) => s.setPanel);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, own = layer.current!;
    own.focus({ preventScroll: true });
    // (the button one has pressed can go with what it did: then the keyboard goes on in the window, and not at the top of the page)
    const watch = new MutationObserver(() => { if (document.activeElement === document.body) own.focus({ preventScroll: true }); });
    watch.observe(own, { childList: true, subtree: true });
    return () => {
      watch.disconnect();
      before?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div ref={layer} tabIndex={-1} className={cls('ui-screen', 'game-window', small && 'small')} role="dialog" aria-label={title}>
      <i ref={rem} className="ui-rem" />
      <Sheet title={title} tabs={tabs} page={page} filled={filled} className={className} onClose={() => setPanel('none')} foot={<Others />}><Small value={small}>{children}</Small></Sheet>
    </div>
  );
}

function Others() {
  const panel = useGameStore((s) => s.panel), setPanel = useGameStore((s) => s.setPanel);
  const keybinds = useAppStore((s) => s.settings.keybinds);
  return (
    <nav className="game-windows" aria-label="Windows">
      {WINDOWS.map(({ id, name, mark, action }) => (
        <Button key={id} kind={id === panel ? undefined : 'quiet'} mark={mark} brief aria-current={id === panel ? 'page' : undefined} onClick={() => setPanel(id)}>
          {name} <kbd className="ui-key">{codeLabel(keybinds[action])}</kbd>
        </Button>
      ))}
    </nav>
  );
}
