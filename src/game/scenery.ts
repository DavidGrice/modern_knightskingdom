// What stands about in each world, and where: the King's court, a guild's hall, Storm's ring, a camp. Some of it is there
// only as the game goes: Cedric's camp is not found before one has earned one's arms, and a tent that was burnt down is no
// more in anybody's way. This is the one place that says so, for what draws it (components/world/Scenery.tsx) and for all
// who are stopped by it (solids.ts). What each place has is in data/dressing.ts and data/hideouts.ts.
import { memoEach, memoLast } from '@/lib/memo';
import { castleStandsOpen } from './castleGates';
import { CASTLE_AT, CASTLES, RIVAL_WALLS, RIVAL_WALLS_AT, RIVER_BRIDGE, RIVER_BRIDGE_AT, type CastleWorld, type Footing } from './data/castles';
import { SMOKED } from './data/campBuilds';
import { CEDRICS_BARS, CEDRICS_CAMP, COURT, DOME, FESTIVE, flagOn, guildHall, JOHNS_STORES, LISTS_ON_A_FEAST_DAY, pennantOn, SIEGE_CAMP, sizeOf, type SetDown } from './data/dressing';
import { BANNER_AT, CEDRICS_BANNER, doesBannerFly } from './data/finds';
import { GUILDS } from './data/guilds';
import { CAMP_ARMOURY, CAMP_PARTS, HIDEOUT_AT, hideoutSpot, type HideoutSite, type CampPart } from './data/hideouts';
import { NPC_BY_ID } from './data/npcs';
import { TERRAIN_REGIONS } from './data/terrainRegions';
import { BATTLE_DOME, CEDRIC_CAMP, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD, FISHING_DOCK, NPC_KING, SIGNPOST, SPRING_AT, STORM_WORLD } from './data/world';
import { placeAt, turnOf, WORLD_DESTINATION_BY_ID } from './data/worlds';
import { feastSet } from './feast/now';
import { DRESSING } from './gardens/plan';
import { campParts, type PartState } from './hideoutCamp';
import { siegeAt, type Siege } from './siegeCamp';
import { isListsClear, LISTS, LISTS_WORLD } from './tilt/grounds';
import { areListsDressed } from './tilt/now';
import { useGameStore } from './store/gameStore';
import { strongholdRot } from './strongholds';
import type { ClaimedPlot } from './types';

/** things that were set down about a spot, and are turned together: on the ground there, or at the height `y` */
export interface Setting {
  x: number;
  z: number;
  y?: number;
  yaw?: number;
  of: readonly SetDown[];
  /** whose camp it is lies hidden until it is found (hideouts.ts, isHidden) */
  hides?: true;
}

const about = ({ x, z }: { x: number; z: number }, of: readonly SetDown[]): Setting => ({ x, z, of });
/** ...as the map of that world lies, which may be turned in the realm (realm/plan.ts) */
const onMapOf = (world: string, { x, z }: { x: number; z: number }, of: readonly SetDown[]): Setting => ({ x, z, yaw: turnOf(world), of });
const footed = ({ x, z, turn }: Footing, of: readonly SetDown[]): Setting => ({ x, z, yaw: turn, of });
/** The rail that keeps two jousters apart, with a red pennant at its north end, where the player sets out, and a blue one at the
 *  other. Where the player has built on their course there is none of it (tilt/grounds.ts). On a feast day there is a good deal more
 *  (tilt/feastDay.ts). */
const RAILS = 5, LENGTH = sizeOf('rail')[0], RAILS_END = (RAILS * LENGTH) / 2 + 0.3, { red: RED, blue: BLUE } = FESTIVE;
const tiltRail = (isClear: boolean, isDressed: boolean): Setting[] => (
  isClear ? [about(LISTS, [
    ...Array.from({ length: RAILS }, (_, i) => ({ what: 'rail' as const, x: 0, z: (i - (RAILS - 1) / 2) * LENGTH, yaw: Math.PI / 2 })),
    ...pennantOn(0, -RAILS_END, 0, RED), ...pennantOn(0, RAILS_END, 0, BLUE), ...(isDressed ? LISTS_ON_A_FEAST_DAY : []),
  ])] : []
);
const pennant = (colour: string): SetDown[] => pennantOn(0, 0, 0, colour);

/** what is there whatever happens */
const ALWAYS: readonly (Setting & { world: string })[] = [
  { world: 'template-01', ...about(NPC_KING, COURT) },
  { world: 'template-01', ...about(NPC_BY_ID.john, JOHNS_STORES) },
  // at either end of the tilt: the red one where the riders come from, the blue one on Richard's side
  { world: 'template-02', ...about(placeAt('template-02', 'redPennant'), pennant(RED)) },
  { world: 'template-02', ...about(placeAt('template-02', 'bluePennant'), pennant(BLUE)) },
  { world: RIVER_BRIDGE_AT.world, ...footed(RIVER_BRIDGE_AT, RIVER_BRIDGE) },
  { world: RIVAL_WALLS_AT.world, ...footed(RIVAL_WALLS_AT, RIVAL_WALLS) },
  { world: STORM_WORLD, ...onMapOf(STORM_WORLD, BATTLE_DOME, DOME) },
  // (its open side is on -z, as whoever looks north has what they look at)
  ...GUILDS.map(({ world, hall, colour }) => ({ world, ...hall, of: guildHall(colour) })),
  // (its heights are told from the lawn, and the middle of the place is a walk that is laid over that)
  { world: 'queens-gardens', ...about(WORLD_DESTINATION_BY_ID['queens-gardens'].origin, DRESSING), y: 0 },
];

/** the castle of a world, if it has one, with its gate open or shut */
const castleOf = (world: string) => (open: boolean): Setting[] => (
  world in CASTLES ? [footed(CASTLE_AT[world as CastleWorld], CASTLES[world as CastleWorld](open))] : []
);

/** Cedric's camp, and the bars he sits behind there once he is beaten */
const cedrics = (found: boolean, beaten: boolean): Setting[] => (
  found ? [onMapOf(CEDRIC_WORLD, CEDRIC_CAMP, beaten ? [...CEDRICS_CAMP, ...CEDRICS_BARS] : CEDRICS_CAMP)] : []
);

/** Cedric's banner on the walls he is having built, as long as nobody has taken it down */
const banner = (flies: boolean): Setting[] => (flies ? [onMapOf(BANNER_AT.world, BANNER_AT, CEDRICS_BANNER)] : []);

/** a part of a band's camp as it is now: whole, in the smoke, or what is left of it once it has burnt */
function partNow({ at: [x, z], of }: CampPart, state: PartState): SetDown[] {
  if (state === 'charred') return [of[0].what === 'tent' ? { what: 'burntTent', x, z, yaw: of[0].yaw } : { what: 'burntStores', x, z }];
  return of.map((thing) => ({ ...thing, x: x + thing.x, z: z + thing.z, ...(thing.colour && state === 'burning' ? { colour: SMOKED } : {}) }));
}
/** A band's camp in the plan of its hideout, on the level ground that was measured there. Its men's weapons are gone with the
 *  last of it. */
function bandsCamp(site: HideoutSite | undefined, ...parts: PartState[]): Setting[] {
  if (!site || !parts[0]) return [];
  const of = [...CAMP_PARTS.flatMap((part, i) => partNow(part, parts[i])), ...(parts.every((part) => part === 'charred') ? [] : CAMP_ARMOURY)];
  return [{ ...hideoutSpot(site), y: site.groundY, yaw: strongholdRot(site), of, hides: true }];
}

/** The camp of a siege: its banner, where it is struck, and to one side of that its marker with the rest. The way out from
 *  the gate is a quarter turn round from the banner's side of the marker. */
const besiegers = (siege: Siege | null): Setting[] => (siege ? [
  { ...siege.banner, of: pennant('#2f5fb3') },
  { ...siege.camp, yaw: Math.atan2(siege.camp.z - siege.banner.z, siege.banner.x - siege.camp.x), of: SIEGE_CAMP },
] : []);

/** The player's flag on a plot they have claimed. Not in its middle but a few steps to the south and east of that: the
 *  middle is where they stand as they claim it (offers.ts), and the founder of a settlement ever after. */
const claimed = (plot: ClaimedPlot | undefined): Setting[] => (plot ? [about({ x: plot.x + 1.8, z: plot.z + 2.4 }, [flagOn(0, 0)])] : []);

/** what asks how much there is of a world's scenery now */
const inWorld = memoEach((world: string) => {
  const always = ALWAYS.filter((setting) => setting.world === world), hideout = HIDEOUT_AT[world];
  const castle = memoLast(castleOf(world)), flag = memoLast(claimed), camp = memoLast(cedrics), colours = memoLast(banner), bands = memoLast(bandsCamp), siege = memoLast(besiegers), rail = memoLast(tiltRail);
  const all = memoLast((...settings: (readonly Setting[])[]): readonly Setting[] => settings.flat());
  return () => {
    const st = useGameStore.getState();
    return all(
      always,
      castle(castleStandsOpen(world)),
      flag(st.claimedWorlds[world]),
      colours(world === BANNER_AT.world && doesBannerFly(st)),
      camp(world === CEDRIC_WORLD && st.completedQuests.includes(CEDRIC_REVEAL_QUEST), st.defeatedCedric),
      bands(hideout, ...(hideout ? campParts(hideout, st) : [])),
      siege(siegeAt(world)),
      rail(world === LISTS_WORLD && isListsClear(st.buildings), world === LISTS_WORLD && areListsDressed()),
    );
  };
});

/** At home, but for what is the player's own or the people's who live there: the signpost at the road, the dock along the bank
 *  of the pond, the spring that the brook runs from, and stones heaped up on every hill. */
const HOME: readonly Setting[] = [
  about(SIGNPOST, [{ what: 'signpost', x: 0, z: 0 }]),
  { x: (FISHING_DOCK.startX + FISHING_DOCK.endX) / 2, z: (FISHING_DOCK.startZ + FISHING_DOCK.endZ) / 2, yaw: FISHING_DOCK.yaw, of: [{ what: 'dock', x: 0, z: 0 }] },
  { ...SPRING_AT, of: [{ what: 'spring', x: 0, z: 0 }] },
  // (a little sunk, for a hilltop is round)
  ...TERRAIN_REGIONS.map((hill) => about(hill, [{ what: 'cairn', x: 0, z: 0, y: -0.05 }])),
];

const atHome = memoLast((feast: readonly Setting[]): readonly Setting[] => (feast.length ? [...HOME, ...feast] : HOME));

/** What stands about in a world now (null: at home, with what is set out there for a feast). The same list as long as it is the
 *  same. */
export const sceneryIn = (world: string | null): readonly Setting[] => (world ? inWorld(world)() : atHome(feastSet()));
