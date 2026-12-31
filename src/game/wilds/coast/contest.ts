// The race along the water: poles on the beach of the Amber Coast, to be ridden by one after the other, out along the edge of the sea and
// back over the land.
import { memoLast } from '@/lib/memo';
import type { Contest } from '../contest';
import { wildY } from '../land';

const POLES = [[-92, 6], [-66, 9], [-36, 12], [-8, 13], [18, 9], [44, 9], [66, 1], [88, -14], [110, -34], [130, -58], [146, -88], [140, -118], [108, -112], [78, -96], [52, -80]] as const;
/** how fast one has to be on the whole (metres a second): a trot alone is not enough, and nobody can gallop all the way */
const PACE = 6.6;
export const strand = memoLast((): Contest => {
  const long = POLES.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - POLES[i][0], z - POLES[i][1]), 0);
  return {
    id: 'strand', place: 'amber-coast', how: 'ride', title: 'The race along the water', marks: 'poles', seconds: Math.round(long / PACE) + 6,
    spots: POLES.map(([x, z]) => ({ x, y: wildY('amber-coast', x, z), z })), first: { gold: 90, leather: 3 }, again: { gold: 18 },
  };
});
