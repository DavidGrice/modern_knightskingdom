// Which places the player can see what stands in: the one they are in, and in the realm those near by as well, so that a castle is
// there before one has come to it, and the homestead behind whoever goes. (Their land is always there: components/realm/Lands.tsx.)
// Who lives in a place, and what goes on there, is only there with the player.
//
// Here is which they are, and who wants to be told when that changes.
import { depthIn, farFrom, HOME_REACH, inRealm, LOTS } from './plan';

/** how near a place has to come, and home: from there the haze and its mountains still hide what comes and goes (metres) */
const NEAR = 300, NEAR_HOME = 850;
/** and how much farther off they are again before it is taken away */
const STAYS = 1.2;
const HOME = { x0: -HOME_REACH, x1: HOME_REACH, z0: -HOME_REACH, z1: HOME_REACH };
const ALL: readonly (string | null)[] = [null, ...Object.keys(LOTS)];

type Places = readonly (string | null)[];
/** those about somebody at (x, z), for whom it `was` these */
export function placesAbout(x: number, z: number, was: Places = []): Places {
  const now = ALL.filter((place) => {
    const [far, near] = place === null ? [Math.max(0, -depthIn(HOME, x, z)), NEAR_HOME] : [farFrom(place, x, z), NEAR];
    return far <= near * (was.includes(place) ? STAYS : 1);
  });
  return now.length === was.length && now.every((place, i) => place === was[i]) ? was : now;
}

let about: Places = [null];
const watching = new Set<() => void>();
export const placesNow = (): Places => about;
export function watchPlaces(tell: () => void): () => void {
  watching.add(tell);
  return () => { watching.delete(tell); };
}
/** the player is at (x, z) of the realm */
export function lookAbout(x: number, z: number): void {
  const now = placesAbout(x, z, about);
  if (now === about) return;
  about = now;
  for (const tell of watching) tell();
}

/** Those whose things are drawn for a player in `destination`, by where they were last: that place in any case, for one who has just
 *  been put there has not looked about yet; and behind a door nothing else. (Out in the open country, which is told as home is, home
 *  itself may be too far off.) */
export function drawnFor(destination: string | null, places: Places): Places {
  if (!inRealm(destination)) return [destination];
  return destination === null || places.includes(destination) ? places : [destination];
}
