// How much of the light of fires, torches, crystals and spells the player wants (the options, "Firelight"). A quality says
// what of it a machine can do (graphicsProfiles.ts); this takes away from that, without anything else getting plainer.
import type { Means } from '@/lib/shining';
import { GRAPHICS_PROFILES } from './graphicsProfiles';
import type { GraphicsQuality } from './store/appStore';

export type Firelight = 'full' | 'plain' | 'low';

export const FIRELIGHTS: readonly { id: Firelight; label: string; blurb: string }[] = [
  { id: 'low', label: 'Low', blurb: 'Fires, torches and crystals light only what is close to them, and throw no shadows. The game runs fastest this way.' },
  { id: 'plain', label: 'No shadows', blurb: 'Fires, torches and crystals light what is near them, but throw no shadows. Try this first if the game stutters near fires.' },
  { id: 'full', label: 'Full', blurb: 'Fires, torches and crystals light what is near them, and the nearest throw moving shadows.' },
];

/** what shining things may cost with these settings */
export function lampsFor({ graphicsQuality, shadows, firelight }: { graphicsQuality: GraphicsQuality; shadows: boolean; firelight: Firelight }): Means {
  const { lamps } = GRAPHICS_PROFILES[graphicsQuality];
  // (Were fewer lamps to light a spot, some of them would end at a line across the ground: so each reaches less far instead.)
  return { ...lamps, reach: firelight === 'low' ? 0.6 : 1, shadows: shadows && firelight === 'full' ? lamps.shadows : 0 };
}
