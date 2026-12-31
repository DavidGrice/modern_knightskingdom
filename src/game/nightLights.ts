// Who carries a torch when it is dark: whoever is out in it and has a hand free. A shield leaves none, nor does a bow.
import type { EnemyData } from './combat';
import { worldEnv } from './env';

/** how dark it has to be, and how light again, for torches in people's hands: not the same, or at dusk they would come and go */
const DARK = 0.5, LIGHT = 0.4;
/** whether people have their torches lit: `was` is whether they had them until now */
export const isDarkOut = (was: boolean): boolean => Math.max(worldEnv.night, worldEnv.under) > (was ? LIGHT : DARK);

/** Of the raiders it is the crossbowmen, one in three or four of them: so a band is seen from afar as it comes up the road at night.
 *  (The dead need none, and a captain has better things in his hands.) */
export const carriesTorch = ({ kind, ranged, who }: Pick<EnemyData, 'kind' | 'ranged' | 'who'>): boolean => kind === 'bandit' && !!ranged && !who;
