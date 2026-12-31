// CLN-29 · the emote wheel's list (moved from lib/minifigRig.ts: it is data, not rigging).

import type { MarkName } from '@/lib/marks';

// convenience emote map (clip + optional chatter sound)
export const EMOTES: { id: string; label: string; mark: MarkName; clip: string }[] = [
  { id: 'wave', label: 'Wave', mark: 'hand', clip: 'anim_r_greet1' },
  { id: 'regal', label: 'Regal wave', mark: 'crown', clip: 'anim_r_regalwave' },
  { id: 'pleased', label: 'Cheer', mark: 'star', clip: 'anim_c_pleased' },
  { id: 'angry', label: 'Grumble', mark: 'flame', clip: 'anim_c_angry' },
  { id: 'think', label: 'Ponder', mark: 'hours', clip: 'anim_c_think' },
  { id: 'jump', label: 'Be startled', mark: 'warn', clip: 'anim_c_surprisejump' },
];
