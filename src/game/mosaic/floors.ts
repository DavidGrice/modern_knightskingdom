// The floors of the great hall. A floor lays itself as one's skills grow: seven fields around its middle, one for each skill.
// Which skills lie side by side on it decides what clasps one can close, and on the three floors together every skill lies
// beside every other exactly once.
import type { SkillId } from '../types';

export type FloorId = 'star' | 'wheel' | 'rose';

export interface Floor {
  id: FloorId;
  name: string;
  short: string;
  /** its fields one after the other, around the middle; the last lies beside the first again */
  order: readonly SkillId[];
}

export const FLOORS: Readonly<Record<FloorId, Floor>> = {
  star: { id: 'star', name: 'Floor of the Star', short: 'Star', order: ['woodcutting', 'building', 'mining', 'smithing', 'combat', 'farming', 'fishing'] },
  wheel: { id: 'wheel', name: 'Floor of the Wheel', short: 'Wheel', order: ['woodcutting', 'mining', 'combat', 'fishing', 'building', 'smithing', 'farming'] },
  rose: { id: 'rose', name: 'Floor of the Rose', short: 'Rose', order: ['woodcutting', 'smithing', 'fishing', 'mining', 'farming', 'building', 'combat'] },
};
export const FLOOR_IDS = Object.keys(FLOORS) as FloorId[];

/** two skills side by side give their clasp once both are at this level */
export const CLASP_LEVEL = 6;

export const neighborsOn = ({ order }: Floor): [SkillId, SkillId][] => order.map((skill, i) => [skill, order[(i + 1) % order.length]]);
