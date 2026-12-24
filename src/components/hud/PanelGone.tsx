import { useEffect } from 'react';
import { useGameStore } from '@/game/store/gameStore';

/** what a panel draws when what it was about is gone — a wall wrecked with its menu open: it shuts, where one that drew
 *  nothing stayed open unseen, with the hero standing still behind it */
export default function PanelGone(): null {
  useEffect(() => useGameStore.getState().setPanel('none'), []);
  return null;
}
