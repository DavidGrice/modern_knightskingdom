// How a calling is shown where one takes it up: its mark, and what the knight takes in their hands for it.
import type { InHand } from '@/game/inHand';
import type { MarkName } from '../../ui/icons/marks';

interface Shown { mark: MarkName; holds: InHand; shield?: true }

export const CALLING_SHOWN: Readonly<Record<string, Shown>> = {
  wanderer: { mark: 'boot', holds: 'fists' },
  woodsman: { mark: 'axe', holds: 'axe' },
  quarryman: { mark: 'pick', holds: 'pickaxe' },
  angler: { mark: 'fish', holds: 'rod' },
  farmhand: { mark: 'wheat', holds: 'fists' },
  artisan: { mark: 'bench', holds: 'hammer' },
  prentice: { mark: 'flame', holds: 'hammer' },
  squire: { mark: 'shield', holds: 'sword', shield: true },
};
