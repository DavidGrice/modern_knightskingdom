// What a dragon's breath does to the homestead: which building it sets
// alight, what goes on burning, where the fire leaps. It lived inside the
// siege's frame loop (components/world/DragonSiegeController.tsx) and moved
// here so that it can be driven, and tested, without a renderer.
//
// Wave 57 (F5): a bounded chain reaction, folded into the same breath tick
// rather than a new timer. Numbers chosen so a dense base visibly catches
// without a siege routinely razing the whole thing: ~9-11 ticks per 55s siege
// * 0.18 spread chance per burning building ~= 1-2 expected extra ignitions in
// a base with real neighbors, hard-capped at 3 simultaneous fires total.
// SPREAD_RADIUS=8m (center-to-center) catches a piece placed right next to
// another (typical footprints run 2-8m; walls in a run touch at ~0m gap)
// without reaching across a spread-out base — an isolated flammable building
// with nothing flammable within 8m never spreads at all, which is the intended
// "build densely at your own risk" read, not "never build wood."
import { useGameStore } from './store/gameStore';
import { BUILDABLE_BY_ID } from './data/buildables';
import { shapeOf } from './data/shapes';
import { buildingsIn } from './byWorld';
import { isBuilt, type PlacedBuilding } from './types';
import type { Spot } from './dragonBreath';
import type { DragonSiegeConfig } from './dragonSiegeConfig';
import { homeGroundY } from './ground';
import { audio } from '@/lib/audio';
import { pick } from '@/lib/rng';

/** how many buildings can be alight at once — the siege keeps one light and
 *  one blaze for each */
export const MAX_BURNING = 3;
const SPREAD_RADIUS = 8;
const SPREAD_CHANCE = 0.18;
/** how long a blaze flares up after each breath on it, in seconds */
export const FLARE_SECONDS = 1.4;

export interface Blaze {
  id: string;
  x: number;
  z: number;
  /** where the foot of its flames is: under the top of the building, so that they come out of its roof */
  y: number;
  /** seconds of flare left; the siege counts it down every frame */
  fireT: number;
}

/** one siege's fire */
export interface Dragonfire {
  /** the buildings alight, at most MAX_BURNING, in the order they caught */
  burning: Blaze[];
  /** "stone holds" has been said; it is said once a siege */
  stoneNoted: boolean;
  /** the building that the breath on its way now goes for (takeAim), which that breath sets alight */
  aim?: string;
}

export function newDragonfire(): Dragonfire {
  return { burning: [], stoneNoted: false };
}

/** how far under a building's top the foot of its flames is (metres): within the roof, with nearly all of the fire over it */
const IN_THE_ROOF = 0.6;
const alight = ({ id, type, x, y = 0, z, scale = 1 }: PlacedBuilding): Blaze => (
  { id, x, z, y: y + Math.max(0, shapeOf(type).top * scale - IN_THE_ROOF), fireT: FLARE_SECONDS }
);

/** wood burns, stone holds — judged by what the piece is mostly built from */
export function flammable(type: string): boolean {
  const def = BUILDABLE_BY_ID[type];
  if (!def) return false;
  const wood = (def.cost.wood ?? 0) + (def.cost.plank ?? 0);
  return wood > (def.cost.stone ?? 0);
}

/** What the next breath goes over: all that is alight; or, with nothing alight, whatever it will set alight; or, with nothing left
 *  that burns, some building of stone, or the middle of the homestead. The jet is seen on its way there before it does anything
 *  (dragonBreath.ts). */
export function takeAim(fire: Dragonfire): Spot[] {
  const here = homestead(useGameStore.getState()), burning = fire.burning.filter(({ id }) => standing(here, id));
  fire.aim = undefined;
  if (burning.length) return burning.map(({ x, y, z }) => ({ x, y, z }));
  const stands = here.filter((b) => isBuilt(b)), burn = stands.filter((b) => flammable(b.type));
  if (!stands.length) return [{ x: 0, y: homeGroundY(0, 0), z: 0 }];
  const target = pick(burn.length ? burn : stands), { x, y, z } = alight(target);
  if (burn.length) fire.aim = target.id;
  return [{ x, y, z }];
}

/** One breath, in three steps. First, whatever was alight but is no longer
 *  standing is dropped from the set. Then, if nothing is alight (the siege's
 *  first breath, or the last blaze has died out), the breath sets one fresh
 *  random building alight (the one it was aimed at) — and that is all it does; the building stays in
 *  the set, flaring, even if this very breath has ruined it. Otherwise every
 *  building alight takes another hit and is dropped at once if it falls
 *  (`leaveRuin` below means a ruin is the only outcome a dragon ever causes),
 *  and each survivor rolls a chance to leap to a fresh flammable neighbor,
 *  capped at MAX_BURNING alight. */
export function breathe(fire: Dragonfire, dragon: Pick<DragonSiegeConfig, 'breathDamage' | 'lines'>): void {
  const st = useGameStore.getState(), harm = dragon.breathDamage * st.gifts.dragonFireTimes;
  // What has fallen since the last breath is no longer alight — above all the
  // building that breath set alight and ruined in one go. It stays in the set
  // until now so that its flare plays out; without this line the breath
  // scorched the ruin again (ROADMAP.md, "a dragon went on burning a building
  // its first breath had already ruined").
  fire.burning = fire.burning.filter((blaze) => standing(homestead(st), blaze.id));

  if (fire.burning.length === 0) {
    const targets = homestead(st).filter((b) => isBuilt(b) && flammable(b.type));
    if (targets.length) {
      const b = targets.find(({ id }) => id === fire.aim) ?? pick(targets);
      st.damageBuilding(b.id, harm, dragon.lines.scorched, true);
      audio.playAt('flame', b.x, b.z, 0.9);
      fire.burning.push(alight(b));
    } else if (!fire.stoneNoted) {
      fire.stoneNoted = true;
      st.notify(dragon.lines.stoneHolds, false, 'keep');
    }
    return;
  }

  for (const blaze of fire.burning) {
    st.damageBuilding(blaze.id, harm, dragon.lines.scorched, true);
    audio.playAt('flame', blaze.x, blaze.z, 0.9);
    blaze.fireT = FLARE_SECONDS;
  }
  const live = homestead(useGameStore.getState());
  fire.burning = fire.burning.filter((blaze) => standing(live, blaze.id));
  const caught = new Set(fire.burning.map((blaze) => blaze.id));
  for (const blaze of [...fire.burning]) {
    if (fire.burning.length >= MAX_BURNING) break;
    if (Math.random() >= SPREAD_CHANCE) continue;
    const candidates = live.filter((o) => !caught.has(o.id) && isBuilt(o) && flammable(o.type)
      && Math.hypot(o.x - blaze.x, o.z - blaze.z) <= SPREAD_RADIUS);
    if (!candidates.length) continue;
    const next = pick(candidates);
    fire.burning.push(alight(next));
    caught.add(next.id);
    audio.playAt('flame', next.x, next.z, 0.8);
    st.notify('The fire spreads to the next building!', true, 'flame');
  }
}

/** the dragons come to the homestead, and what stands on a claim elsewhere is out of their fire's way */
const homestead = (st: { buildings: readonly PlacedBuilding[] }) => buildingsIn(st.buildings, null);

/** whether there is fire to be seen on it: for as long as it stands, and one that is gone while its last flare plays out */
export const burns = ({ id, fireT }: Blaze, buildings: readonly PlacedBuilding[]): boolean => fireT > 0 || standing(buildings, id);

function standing(buildings: readonly PlacedBuilding[], id: string): boolean {
  const b = buildings.find((x) => x.id === id);
  return !!b && isBuilt(b);
}
