'use client';
// One-stop-shop tab bar (Phase 22): the "menu family" panels share this
// header, so opening any of them (I is the front door) reads as one tabbed
// menu — hop between Satchel/Crafting/Quests/Abilities/Roster/Lore without
// closing. The old hotkeys still deep-link straight to their tab; contextual
// panels (dialogue, shop, travel, parley, guild hall, emotes) stay standalone.
// Which they are is GameWindow.tsx's table: a window made of the kit has them in its foot, and not here.
import { useGameStore, type PanelId } from '@/game/store/gameStore';
import { useAppStore } from '@/game/store/appStore';
import { codeLabel } from '@/game/data/keybinds';
import Ico from '../ui/Ico';
import { WINDOWS } from './GameWindow';

const ICONS: Partial<Record<PanelId, string>> = { inventory: '🎒', crafting: '🔨', quests: '📜', skills: '⭐', villagers: '👥', chronicle: '📖' };

export default function MenuTabs() {
  const panel = useGameStore((s) => s.panel);
  const setPanel = useGameStore((s) => s.setPanel);
  const keybinds = useAppStore((s) => s.settings.keybinds);
  return (
    <div className="menu-tabs">
      {WINDOWS.map((t) => (
        <button key={t.id} className={panel === t.id ? 'active' : ''} onClick={() => setPanel(t.id)}>
          <span className="mt-icon"><Ico e={ICONS[t.id]!} /></span> {t.name} <span className="mt-key">{codeLabel(keybinds[t.action])}</span>
        </button>
      ))}
    </div>
  );
}
