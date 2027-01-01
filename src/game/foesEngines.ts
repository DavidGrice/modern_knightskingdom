// The siege engines that foes bring before the homestead. Each is turned on one finished piece of it after another, and
// what it throws harms the piece it was aimed at, and nothing else, when it comes down there (siege.ts's burst).
//
// Cedric's war party has two that work by themselves (components/world/CedricSiege.tsx), and brings a man who works a third
// (enemyAi/siegeEngine.ts).
import { pick } from '@/lib/rng';
import { heightOf } from './data/buildables';
import { KEEP_PART_BY_ID, KEEP_SOCKETS } from './data/keep';
import { buildingsIn } from './byWorld';
import { bring, type EngineAtWork, type Spot } from './engines';
import { letFly } from './siege';
import { siteSocketWorld } from './sites/sites';
import type { GameState } from './store/gameStore';
import { isBuilt } from './types';

/** A finished piece of the homestead, a placed one or (`keep`) one of the keep's, and the spot of it to aim at */
export interface Mark extends Spot { readonly id: string; readonly keep: boolean }

/** ...and the engine that is turned on it */
export interface FoesEngine extends EngineAtWork { mark?: Mark }

type Homestead = Pick<GameState, 'buildings' | 'keep'>;

const keepPieceStands = ({ keep }: Homestead, socket: string): boolean => !!keep?.parts[socket] && (keep.built[socket] ?? 0) >= 1;

/** Everything a foe's engine may be turned on. (The keep's own synthetic building, gameStore's foundKeep, is none of it: it
 *  is there for the player to act on, and brought to 0 HP it would be gone and leave the castle itself standing.) */
export function marksIn(st: Homestead): Mark[] {
  const { buildings, keep } = st;
  return [
    ...buildingsIn(buildings, null).filter((b) => isBuilt(b) && b.type !== 'keep')
      .map(({ id, type, x, y = 0, z, scale = 1 }): Mark => ({ id, keep: false, x, y: y + (heightOf(type) * scale) / 2, z })),
    ...KEEP_SOCKETS.filter(({ id }) => keepPieceStands(st, id)).map(({ id }): Mark => {
      const { x, z } = siteSocketWorld({ ...keep!, layout: 'grandKeep' }, id)!;
      return { id, keep: true, x, y: (keep!.y ?? 0) + heightOf(KEEP_PART_BY_ID[keep!.parts[id]].piece) / 2, z };
    }),
  ];
}
const stillStands = (st: Homestead, { id, keep }: Mark): boolean => (
  keep ? keepPieceStands(st, id) : st.buildings.some((b) => b.id === id && isBuilt(b))
);

/** how fast one is turned (radians a second), and how long before it is loaded that is begun (seconds): half round in that
 *  time */
const TURNS = 0.6;
export const TAKES_AIM = 5.5;

/** One frame of an engine that is loaded in `left` seconds, turned on what it is to strike: something else, if that has
 *  fallen meanwhile. Whether it points there. */
export function takeAim(e: FoesEngine, st: Homestead, left: number, dt: number): boolean {
  if (e.mark && left <= dt && !stillStands(st, e.mark)) e.mark = undefined;
  if (!e.mark && left < TAKES_AIM) {
    const marks = marksIn(st);
    if (marks.length) e.mark = pick(marks);
  }
  return !!e.mark && bring(e, e.mark, TURNS, dt);
}

/** It throws at that, which takes `harm` by it, for the reason `cause`. What it is turned on next is to be found. */
export function throwAtMark(e: FoesEngine, harm: number, cause: string): void {
  const mark = e.mark!;
  letFly(e, { byPlayer: false, mark: { ...mark, harm, cause } }, mark);
  e.mark = undefined;
}
