// Who comes to live with the player, and when. The first six come for beds and buildings. More than that come only where life is
// good: where most of what makes people content is there (contentment.ts), and no more than one of them in a day. A settlement
// draws people in the same way once it stands, as each day begins (slices/villagerSlice.ts).
import { bedsAtHome, isBed } from './beds';
import { lifeIn, type Realm } from './contentment';
import { homeVillagers, LATER_NAMES, livesIn, MAX_VILLAGERS, VILLAGER_NAMES, villagerRequirement } from './data/villagers';
import { worldEnv } from './env';
import type { GameState } from './store/gameStore';
import { inWorld, isBuilt, isHomeBuilding, type Villager } from './types';

/** so many come for a bed and a finished house, whatever life there is like */
export const FIRST_FOLK = 6;
/** ...the others where so much is there of all that makes people content */
export const GOOD_LIFE = 0.6;
/** so many live in one settlement at the most */
export const SETTLEMENT_FOLK = 6;

/** a name that nobody of the player's people has yet */
export function freeName(villagers: readonly Villager[]): string {
  const taken = new Set(villagers.map((v) => v.name));
  return [...VILLAGER_NAMES, ...LATER_NAMES].find((n) => !taken.has(n)) ?? `Villager ${villagers.length + 1}`;
}

export interface NextComer {
  /** what has to be there for them, and what is */
  beds: number;
  buildings: number;
  has: { beds: number; buildings: number };
  /** how good life is now, of 1, if they ask for that; null: they do not */
  life: number | null;
  /** all of it is there */
  comes: boolean;
}

/** What the next one at home waits for; null with no room for anybody else. */
export function nextComer(st: Realm): NextComer | null {
  const folk = homeVillagers(st.villagers).length;
  if (folk >= MAX_VILLAGERS) return null;
  const need = villagerRequirement(folk + 1), finished = st.buildings.filter((b) => isHomeBuilding(b) && isBuilt(b));
  const has = { beds: bedsAtHome(finished), buildings: finished.length }, life = folk < FIRST_FOLK ? null : lifeIn(null, st);
  return { ...need, has, life, comes: has.beds >= need.beds && has.buildings >= need.buildings && (life === null || life >= GOOD_LIFE) };
}

/** Whether somebody comes along the road now: the later ones, no more than one in a day. */
export function somebodyComes(st: Realm): boolean {
  const next = nextComer(st);
  return !!next?.comes && (next.life === null || !st.chronicle.some((h) => h.kind === 'newcomer' && h.day === worldEnv.dayCount));
}

/** Those who move into the settlements as this day begins: one to each that has a bed to spare and where life is good. */
export function settlersToday(st: Realm & Pick<GameState, 'settlements'>): string[] {
  return Object.keys(st.settlements).filter((world) => {
    const folk = st.villagers.filter((v) => livesIn(v) === world).length, beds = st.buildings.filter((b) => isBed(b) && isBuilt(b) && inWorld(b, world)).length;
    return folk > 0 && folk < SETTLEMENT_FOLK && beds > folk && lifeIn(world, st) >= GOOD_LIFE;
  });
}
