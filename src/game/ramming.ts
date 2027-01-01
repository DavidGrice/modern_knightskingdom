// What a battering ram is run into: the player's own, pushed ahead of them, and the one the raiders bring. It is the first
// thing that is solid before its front, wherever on it that is, and only a piece that somebody built, be it a castle's. So
// through a breach as wide as a gate it is pushed on.
import type { GameState } from './store/gameStore';
import { groundYIn } from './ground';
import { WALK_HIGH, WALK_LOW } from './navgrid';
import { siteGate, sitesIn } from './sites/sites';
import { metFirst, within, type Solid } from './solidGeometry';
import { solidsIn } from './solids';
import { standsOpen } from './types';

/** Where a ram begins, at its foot, which way it points and how far it reaches from there to the tip of its head (metres);
 *  `y` where that is not on the ground */
export interface RamsPlace { readonly x: number; readonly y?: number; readonly z: number; readonly yaw: number; readonly long: number }
/** how near its tip something takes a blow, and how broad a ram is, to either side (metres) */
const STRIKES = 0.3, BROAD = 1;

/** a piece that somebody built (solidGeometry.ts's `of`, `socket`) */
type Piece = Solid & { readonly of: string };
/** The first piece that a ram is up against, or in. It passes through what stands open, and through itself. */
export function ramMeets(
  st: Pick<GameState, 'buildings' | 'gateOpen' | 'keep' | 'sites'>, world: string | null, { x, z, yaw, long, y = groundYIn(world, x, z) }: RamsPlace, ram?: string,
): Piece | null {
  const isShut = (solid: Solid): solid is Piece => {
    const { of, socket } = solid;
    if (!of || of === ram) return false;
    if (!socket) return !st.buildings.some((b) => b.id === of && standsOpen(b, st.gateOpen));
    return siteGate(sitesIn(st, world).find(({ id }) => id === of)!, socket) !== 'open';
  };
  // (as broad and as round as somebody who walks along it from its one end to the other)
  const to = long + STRIKES - BROAD, from = Math.min(BROAD, to), dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  const body = { r: BROAD, low: y + WALK_LOW, high: y + WALK_HIGH }, reach = long / 2 + BROAD;
  const near = within(solidsIn(world), x + (dx * long) / 2, z + (dz * long) / 2, reach).filter(isShut);
  return metFirst(near, x + dx * from, z + dz * from, dx * (to - from), dz * (to - from), body);
}
