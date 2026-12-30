// The feast that is on, if one is: what was set out for it, and the places there. It is kept apart from all that happens at one
// (feast.ts) for whoever the store leans on: what stands about (scenery.ts), and so what is solid (solids.ts); and for the evening
// (tavern.ts), which waits as long as somebody calls to a feast.
import type { Setting } from '../scenery';
import type { Seat } from '../seats';

type Spot = { x: number; z: number };

/** A place at a feast: where one goes to have it and what one looks at there, and the seat, if one sits; `by` is the table */
export interface Place { at: Spot; about: Spot; seat?: Seat; by?: Setting }

export interface Feast {
  /** the fire it is held by: the building, and where it burns */
  fire: { id: string } & Spot;
  /** the tables, tents, flags and torches */
  set: readonly Setting[];
  /** the places, those at the tables first, in the order in which the player's own people take them */
  places: readonly Place[];
  /** whose they are by now */
  taken: Map<string, Place>;
  /** the guests are on their way; everybody eats; the guests go home again, and what was set out is cleared away */
  part: 'comes' | 'eats' | 'goes';
  /** the seconds since that began */
  since: number;
}

let on: Feast | null = null;
export const feastNow = (): Feast | null => on;
export const setFeast = (feast: Feast | null): void => { on = feast; };

const NOTHING: readonly Setting[] = [];
/** what stands at home for a feast: the same list as long as it is the same */
export const feastSet = (): readonly Setting[] => on?.set ?? NOTHING;

/** whether everybody at home is called to one */
export const feastCalls = (): boolean => !!on && on.part !== 'goes';

const isOn = (place: Place | undefined): place is Place => !!place && !!on?.places.includes(place);
/** the first of `these` that is nobody's */
function firstFree(these: readonly Place[]): Place | undefined {
  const others = new Set(on?.taken.values());
  return these.find((place) => !others.has(place));
}

/** whether there is a place at the feast for somebody: theirs, or one that is nobody's yet */
export const hasPlace = (id: string): boolean => isOn(on?.taken.get(id)) || !!firstFree(on?.places ?? []);

/** somebody's place at the feast: the one that is theirs already, or else the first that is nobody's of `these` (all there are);
 *  null with none left */
export function placeFor(id: string, these: readonly Place[] = on?.places ?? []): Place | null {
  if (!on) return null;
  const { taken } = on, had = taken.get(id);
  if (isOn(had)) return had;
  taken.delete(id);
  const free = firstFree(these);
  if (free) taken.set(id, free);
  return free ?? null;
}

/** somebody could not get to their place: it is nobody's any more */
export function strike(place: Place): void {
  if (on) on.places = on.places.filter((one) => one !== place);
}
