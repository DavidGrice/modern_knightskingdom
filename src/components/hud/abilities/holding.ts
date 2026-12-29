// Where a plate would come to lie that one holds over the shield.
import { givesWay } from '@/game/mosaic/laying';
import type { Laid, Spot } from '@/game/mosaic/mosaic';
import { plateOf, type PlateId } from '@/game/mosaic/plates';
import type { ShieldId } from '@/game/mosaic/shields';

/** a plate that has been chosen, and how many quarter turns to the right it is held */
export interface Held { id: PlateId; turn: number }

export interface Landing {
  spot: Spot;
  /** the plates that would have to give way; null if it would stick out over the rim */
  gone: readonly PlateId[] | null;
}

/** how many stones a plate is wide and high as it is held */
export function sizeOf({ id, turn }: Held): [wide: number, high: number] {
  const stones = plateOf(id)?.turns[turn] ?? [];
  return [Math.max(0, ...stones.map(({ x }) => x + 1)), Math.max(0, ...stones.map(({ y }) => y + 1))];
}

/** an emblem always stands upright */
export const canTurn = (id: PlateId): boolean => plateOf(id)?.kind !== 'emblem';

const NEAR = [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1], [-1, -1], [1, -1], [1, 1], [-1, 1]] as const;

/** Where a plate lands that is held with its middle over x, y (in stones, from the shield's upper left place): on the nearest
 *  free spot no more than a stone away, else where others give way to it, else right there, though it may stick out. */
export function landingAt(shield: ShieldId, laid: Laid, held: Held, x: number, y: number): Landing {
  const [wide, high] = sizeOf(held), left = Math.round(x - wide / 2), top = Math.round(y - high / 2);
  const tried = NEAR.map(([dx, dy]): Landing => {
    const spot: Spot = [left + dx, top + dy, held.turn];
    return { spot, gone: givesWay(shield, laid, held.id, spot) };
  });
  const far = ({ spot }: Landing) => Math.hypot(spot[0] + wide / 2 - x, spot[1] + high / 2 - y);
  const free = tried.filter(({ gone }) => gone && !gone.length).sort((a, b) => far(a) - far(b));
  return free[0] ?? tried.slice(0, 5).find(({ gone }) => gone) ?? tried[0];
}

/** the same for exactly one spot, as one moves it with the arrow keys */
export const landingOn = (shield: ShieldId, laid: Laid, { id }: Held, spot: Spot): Landing => ({ spot, gone: givesWay(shield, laid, id, spot) });
