'use client';
import { useGameStore } from '@/game/store/gameStore';

/** the ✕ in a panel's corner */
export default function PanelClose() {
  const setPanel = useGameStore((s) => s.setPanel);
  return <button className="panel-close" aria-label="Close" onClick={() => setPanel('none')}>✕</button>;
}
