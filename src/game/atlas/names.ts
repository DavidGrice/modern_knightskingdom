// What a place is called, for whoever is there: the words beside its map.
import { capital } from '@/lib/words';
import { ARENA_ENV_BY_ID, arenaState } from '../arena';
import { CULTIVATED_PLOTS } from '../data/cultivatedPlots';
import { GROUNDS } from '../data/grounds';
import { doorLabelOf } from '../data/interiors';
import { TERRAIN_REGIONS } from '../data/terrainRegions';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import type { GameState } from '../store/gameStore';

/** Where the player is: in a room by the name of its building; at home by that of the plot of land or the hill they stand on, if it
 *  is one that has a name. */
export function nameHere(st: Pick<GameState, 'destination' | 'interior' | 'buildings' | 'villagers'>, { x, z }: { readonly x: number; readonly z: number }): string {
  const world = st.destination, inside = st.interior !== null && st.buildings.find(({ id }) => id === st.interior);
  if (inside) return capital(doorLabelOf(inside, st.villagers));
  if (world === 'arena' && arenaState.env) return ARENA_ENV_BY_ID[arenaState.env].name;
  if (world !== null) return WORLD_DESTINATION_BY_ID[world].name;
  const plot = [...GROUNDS, ...CULTIVATED_PLOTS].find((of) => Math.abs(x - of.x) <= of.halfX && Math.abs(z - of.z) <= of.halfZ);
  return (plot ?? TERRAIN_REGIONS.find((of) => Math.abs(x - of.x) <= of.half && Math.abs(z - of.z) <= of.half))?.name ?? 'The Homestead';
}
