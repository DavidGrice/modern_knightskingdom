// Supper: each evening the homestead's folk eat from the player's stores, at a long table or by the fire at home
// (ai/actions/eatSupper.ts), and whoever has eaten works faster the day after (data/trips.ts, and the builders in slices/villagerSlice.ts). Whoever has not
// works as they always did: nobody starves, and an empty store makes nobody worse off.
//
// The guards are on their watch and keep out of it, and a settlement feeds itself.
import { worldEnv } from './env';
import { seatsAt } from './seats';
import { isBuilt, isHome, type ItemId, type PlacedBuilding, type Villager } from './types';
import { villagerMobs } from './villagerMobs';
import { counted } from '@/lib/words';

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
/** Whether there is that or a seat at a table (seats.ts): without, there is no supper. */
export const isServed = (buildings: readonly PlacedBuilding[]): boolean => !!hearth(buildings) || seatsAt(buildings).length > 0;

interface Home { villagers: readonly Villager[]; buildings: readonly PlacedBuilding[] }
/** Somebody's own seat at a table, the same one every evening: those who have lived there longest have one first. Null with none for
 *  them. */
export function seatFor({ id }: Pick<Villager, 'id'>, { villagers, buildings }: Home): ReturnType<typeof seatsAt>[number] | null {
  return seatsAt(buildings)[villagers.filter(isFedHere).findIndex((v) => v.id === id)] ?? null;
}

/** whether they have had this day's supper... */
export const hasSupped = (v: Eater, day = worldEnv.dayCount): boolean => v.ateOn === day;
/** ...and whether they are fed: a supper lasts until the end of the day after it */
export const isFed = (v: Eater, day = worldEnv.dayCount): boolean => hasSupped(v, day) || hasSupped(v, day - 1);

/** What the Roster says of it, or null with nobody who would come. */
export function supperWords({ villagers, buildings, inventory }: Home & { inventory: Stores }): string | null {
  const eaters = villagers.filter(eatsHere).length, meals = mealsIn(inventory);
  if (!eaters) return null;
  const faster = 'Whoever has eaten works a tenth faster the next day.', taken = seatsAt(buildings).slice(0, eaters), others = eaters - taken.length;
  if (!isServed(buildings)) return `Build a Campfire at home, or a Long Table with room behind its benches, and everybody who lives there, all but the guards, has supper by it every evening, from your stores. ${faster}`;
  const table = `at your ${new Set(taken.map((seat) => seat.table)).size > 1 ? 'tables' : 'table'}`, byTheFire = `${others > 1 ? 'the others' : 'one'} by the fire`;
  const where = !taken.length ? ' by the fire' : !others ? ` ${table}` : hearth(buildings) ? `, ${taken.length} of them ${table} and ${byTheFire}` : ` ${table}, ${taken.length} at a time`;
  return `Every evening everybody who lives at home, all but the guards, has supper${where}: bread, cooked fish or pottage from your stores. The last ${YOURS} of each stay yours. `
    + `${meals ? `There is enough for ${counted(meals, 'supper')} now` : 'There is nothing for them now'}, and ${counted(eaters, 'person comes', 'people come')} to eat. ${faster}`;
}
