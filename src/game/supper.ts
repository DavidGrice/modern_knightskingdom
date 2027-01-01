// Supper: each evening the homestead's folk eat from the player's stores, in the tavern (ai/actions/goToTavern.ts), at a long table
// or by the fire at home (ai/actions/eatSupper.ts), and whoever has eaten works faster the day after (data/trips.ts, and the
// builders in slices/villagerSlice.ts). Whoever has not works as they always did: nobody starves, and an empty store makes nobody
// worse off.
//
// The guards are on their watch and keep out of it, and a settlement feeds itself.
import { isEvening } from './data/villagers';
import { worldEnv } from './env';
import { navMade } from './navgrid';
import { isComeTo, SEATS_INSIDE, seatsAt } from './seats';
import { solidsIn } from './solids';
import type { Solid } from './solidGeometry';
import { isBuilt, isHome, type ItemId, type PlacedBuilding, type Villager } from './types';
import { villagerMobs } from './villagerMobs';
import { wayIn } from './wayOut';
import { memoLast } from '@/lib/memo';
import { hashId } from '@/lib/rng';
import { counted, listed } from '@/lib/words';

/** What they eat, in the order they take it: plain fare. A stew or a tart is the player's own. */
export const FARE = ['bread', 'cooked_fish', 'pottage'] as const;
/** so many of each are the player's, and stay */
export const YOURS = 3;
/** whoever has eaten makes their trips in so much of the time, and builds as much faster */
export const FED_TRIPS = 0.9;

type Stores = Partial<Record<ItemId, number>>;
const theirs = (stores: Stores, dish: ItemId): number => Math.max(0, (stores[dish] ?? 0) - YOURS);
/** what the next of them gets, or null with nothing left that is theirs */
export const nextMeal = (stores: Stores) => FARE.find((dish) => theirs(stores, dish) > 0) ?? null;
/** how many suppers the stores have for them */
export const mealsIn = (stores: Stores): number => FARE.reduce((n, dish) => n + theirs(stores, dish), 0);

type Eater = Pick<Villager, 'id' | 'job' | 'world' | 'ateOn'>;
const isFedHere = (v: Eater): boolean => v.job !== 'defender' && isHome(v);
/** Whether somebody has their supper from the player's stores: not before they are at the door of their new home. */
export const eatsHere = (v: Eater): boolean => isFedHere(v) && !villagerMobs[v.id]?.arriving;
/** the fire at home, which whoever has no seat at a table has it by */
export const hearth = (buildings: readonly PlacedBuilding[]): PlacedBuilding | null =>
  buildings.find((b) => b.type === 'campfire' && isBuilt(b) && isHome(b)) ?? null;
/** ...and the tavern there, where they rather have it than anywhere else (tavern.ts), if a way leads to its door */
export const tavernAt = (buildings: readonly PlacedBuilding[]): PlacedBuilding | null => tavernWith(buildings, solidsIn(null), navMade());
const tavernWith = memoLast((buildings: readonly PlacedBuilding[], solids: readonly Solid[], _ways: object): PlacedBuilding | null => (
  buildings.find((b) => b.type === 'tavern' && isBuilt(b) && isHome(b) && isComeTo(wayIn(b, solids))) ?? null
));
/** Whether there is one of the two or a seat at a table (seats.ts): without, there is no supper. */
export const isServed = (buildings: readonly PlacedBuilding[]): boolean => !!hearth(buildings) || !!tavernAt(buildings) || seatsAt(buildings).length > 0;

interface Home { villagers: readonly Villager[]; buildings: readonly PlacedBuilding[] }
type Who = Pick<Villager, 'id'>;
/** Everybody has a seat of their own, the same one every evening, as long as there are any: those who have lived there longest have
 *  one first. This is whose turn it is, from 0; -1 for whoever does not eat there. */
export const turnOf = ({ id }: Who, villagers: Home['villagers']): number => villagers.filter(isFedHere).findIndex((v) => v.id === id);
/** The number of the one they have in the tavern (seats.ts's seatsIn), whose seats go before all others; null with none for them... */
export function seatInside(who: Who, { villagers, buildings }: Home): number | null {
  const turn = turnOf(who, villagers);
  return turn >= 0 && turn < SEATS_INSIDE && tavernAt(buildings) ? turn : null;
}
/** ...the one that they have at a table outside, if not in there... */
export const seatFor = (who: Who, { villagers, buildings }: Home): ReturnType<typeof seatsAt>[number] | null => (
  seatsAt(buildings)[turnOf(who, villagers) - (tavernAt(buildings) ? SEATS_INSIDE : 0)] ?? null
);
/** ...and whether they have either */
export const hasSeat = (who: Who, home: Home): boolean => seatInside(who, home) !== null || !!seatFor(who, home);

/** They do not all begin in the same moment: some a little after the others, up to a third of an hour. */
const comesLater = (id: string): number => (hashId(id) % 10) / 9 / 72;
/** whether it is time for somebody to go to supper: the day's work is done, and it is not yet time for bed */
export const isSupperTime = (id: string): boolean => isEvening(worldEnv.time) && isEvening(worldEnv.time - comesLater(id));

/** whether they have had this day's supper... */
export const hasSupped = (v: Eater, day = worldEnv.dayCount): boolean => v.ateOn === day;
/** ...and whether they are fed: a supper lasts until the end of the day after it */
export const isFed = (v: Eater, day = worldEnv.dayCount): boolean => hasSupped(v, day) || hasSupped(v, day - 1);

/** What the Roster says of it, or null with nobody who would come. */
export function supperWords({ villagers, buildings, inventory }: Home & { inventory: Stores }): string | null {
  const eaters = villagers.filter(eatsHere).length, meals = mealsIn(inventory);
  if (!eaters) return null;
  const faster = 'Whoever has eaten works a tenth faster the next day.';
  if (!isServed(buildings)) return `Build a Campfire or a Tavern at home, or a Long Table with room behind its benches, and everybody who lives there, all but the guards, has supper there every evening, from your stores. ${faster}`;
  // how many have a seat in the tavern, who has one at a table outside, and for how many there is none
  const inside = tavernAt(buildings) ? Math.min(SEATS_INSIDE, eaters) : 0, outside = seatsAt(buildings).slice(0, eaters - inside), none = eaters - inside - outside.length;
  const table = `at your ${new Set(outside.map((seat) => seat.table)).size > 1 ? 'tables' : 'table'}`, sit = outside.length;
  const where = inside ? ` in your tavern${sit || none ? `: ${listed([`${inside} at its tables`, ...(sit ? [`${sit} ${table} outside`] : []), ...(none ? [`${none} on their feet`] : [])])}` : ''}`
    : !sit ? ' by the fire' : !none ? ` ${table}` : hearth(buildings) ? `, ${sit} of them ${table} and ${none > 1 ? 'the others' : 'one'} by the fire` : ` ${table}, ${sit} at a time`;
  return `Every evening everybody who lives at home, all but the guards, has supper${where}. They have bread, cooked fish or pottage from your stores, and the last ${YOURS} of each stay yours. `
    + `${meals ? `There is enough for ${counted(meals, 'supper')} now` : 'There is nothing for them now'}, and ${counted(eaters, 'person comes', 'people come')} to eat. ${faster}`;
}
