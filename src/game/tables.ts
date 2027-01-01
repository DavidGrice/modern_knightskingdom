// Where each of the homestead's folk has supper (ai/actions/eatSupper.ts): at a long table on their own seat (seats.ts), and on
// their feet by the fire when there is none for them.
import { isRoomAt, seatByFire } from './fireside';
import { navOwnReachable } from './navgrid';
import { seatOf, seatsAt } from './seats';
import type { GameState } from './store/gameStore';
import { hearth, seatFor } from './supper';
import type { Villager } from './types';
import { SUPPER, workSignals } from './workSignal';

type Spot = { x: number; z: number };

/** where they go, what they look at there, the piece that is, and which of its seats is theirs (absent: they stand); `name` is how
 *  others know that the place is taken */
export interface Place { at: Spot; about: Spot; piece: string; seat?: number; name: string }

/** The place that somebody goes to now who is at `now`: their own seat; without one, or when there is no way to it, their place by the
 *  fire; and without that the first seat that nobody is on or on the way to. Null with none of them. */
export function placeAtSupper(who: Villager, now: Spot, st: Pick<GameState, 'buildings' | 'villagers'>): Place | null {
  const taken = new Set(Object.entries(workSignals).flatMap(([id, { kind, targetId }]) => (kind === SUPPER && id !== who.id ? [targetId] : [])));
  const sit = ({ table, nth }: ReturnType<typeof seatsAt>[number]): Place | null => {
    const at = seatOf(table, nth).from, name = `${table.id}:${nth}`;
    return !taken.has(name) && isRoomAt(null, at.x, at.z) && navOwnReachable(now.x, now.z, at.x, at.z) ? { at, about: table, piece: table.id, seat: nth, name } : null;
  };
  const own = seatFor(who, st), theirs = own && sit(own);
  if (theirs) return theirs;
  const fire = hearth(st.buildings), at = fire && seatByFire(who, fire, st);
  if (at) return { at, about: fire, piece: fire.id, name: fire.id };
  for (const seat of seatsAt(st.buildings)) {
    const place = sit(seat);
    if (place) return place;
  }
  return null;
}
