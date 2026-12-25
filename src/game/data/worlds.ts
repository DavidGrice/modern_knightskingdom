// The places one can go to: the realm's worlds, the Crypt, the arena and the six challenge grounds.
//
// The worlds and the challenge grounds are the original game's own maps, each a landscape in one file with everything that
// stood on it (game/templateBake.ts makes one ready to be drawn). They are laid out far off the homestead, side by side in
// the same space: `origin` is where the middle of a place comes to lie, so going there is no more than being put down
// there. A journey is offered on the travel map (TravelPanel.tsx) from the homestead's signpost.
//
// How far one can walk is a matter of the landscape itself in the eight worlds with a place to arrive (game/valley.ts);
// everywhere else, and in those until their ground is laid, it is `radius` round the origin.
import type { ItemId } from '../types';
import { DUNGEON_ORIGIN, REACH_LIMIT } from '../dungeon';
import { WORLD_PLACES, type Place, type PlacedWorld } from './places';
import type { SkyId } from './skies';

/** Metres to one unit of a landscape's file, where its destination says nothing else (`worldScale`). The homestead's
 *  meadow and the challenge grounds are drawn at it, and all that is there was laid out to it. */
export const TEMPLATE_WORLD_SCALE = 0.32;

/** The scale of the eight worlds. They were made smaller three times, after playing them, the last time in August 2026: a
 *  castle is 29 m wide now. Nothing else has to be changed with it, for the places there are written in the landscapes' own
 *  units (data/places.ts). */
export const WORLD_SCALE = 0.075;

export interface WorldDestination {
  id: string;
  name: string;
  blurb: string;
  thumb: string;
  model: string;
  /** the point of that file, in its own units, that lies at `origin` and at height 0; heights grow downwards in it. In the
   *  eight worlds it was the middle of the landscape and its lowest point, as the file had them while some of its parts
   *  still lay the wrong way round (lib/modelPoses.ts): all that has been built there since is measured from it. */
  middle?: readonly [x: number, y: number, z: number];
  origin: { x: number; z: number };
  radius: number;
  loot?: Partial<Record<ItemId, number>>;
  lootText?: string;
  /** metres to one unit of its landscape's file; TEMPLATE_WORLD_SCALE where it is left out */
  worldScale?: number;
  /** which of the skies is behind it: 'grass' where it is left out, and none (`null`) under the ground */
  sky?: SkyId | null;
  /** what is heard there (lib/ambience.ts), and whether wild falcons and bats are about (Wildlife.tsx); 'meadow' where it
   *  is left out */
  ambience?: 'meadow' | 'mountain' | 'ruins' | 'silent';
  /** G-12a · the challenge ground this one needs passed first (data/campaign.ts's destinationOpen, which also keeps a
   *  ground open to a save that has been there or has progress there). Absent = always open. */
  requires?: string;
}

/** A point of a destination's landscape (`localX`, `localZ`: its own units, from its middle) as a point of the world. */
export function resolveDestPoint(dest: WorldDestination, localX: number, localZ: number): { x: number; z: number } {
  const scale = dest.worldScale ?? TEMPLATE_WORLD_SCALE;
  return { x: dest.origin.x + localX * scale, z: dest.origin.z + localZ * scale };
}

export const WORLD_DESTINATIONS: WorldDestination[] = [
  {
    id: 'template-01', name: "The King's Approach",
    blurb: 'The royal castle, at the end of a paved road across its own green valley.',
    thumb: '/assets/worlds/thumbs/template-01.png', model: '/assets/worlds/template-01.glb', middle: [1923.415, 205.578, 977.665],
    origin: { x: 1000, z: 1000 }, radius: 105, worldScale: WORLD_SCALE,
    loot: { gold: 12 }, lootText: 'You gather coins dropped along the procession road (+12 gold).',
  },
  {
    id: 'template-02', name: 'The Tourney Grounds',
    blurb: 'An old tournament field where mounted knights once ran at each other in earnest.',
    thumb: '/assets/worlds/thumbs/template-02.png', model: '/assets/worlds/template-02.glb', middle: [1370.389, 14.058, 435.913],
    origin: { x: 1300, z: 1000 }, radius: 134.5, worldScale: WORLD_SCALE,
    loot: { plank: 4 }, lootText: 'You salvage sound timber from a broken lance rack (+4 planks).',
  },
  {
    id: 'template-03', name: 'The River Landing',
    blurb: 'A quiet river crossing with a loading dock, cart tracks, and a hint of trade.',
    thumb: '/assets/worlds/thumbs/template-03.png', model: '/assets/worlds/template-03.glb', middle: [1648.113, 93.578, 1243.335],
    origin: { x: 1600, z: 1000 }, radius: 128, worldScale: WORLD_SCALE,
    loot: { wood: 6, stone: 4 }, lootText: 'Goods left on the dock are yours for the taking (+6 wood, +4 stone).',
  },
  {
    id: 'template-04', name: 'The Siege Camp',
    blurb: "A war machine still stands aimed at a keep it never breached.",
    thumb: '/assets/worlds/thumbs/template-04.png', model: '/assets/worlds/template-04.glb', middle: [1375.618, 347.916, -1436.167],
    origin: { x: 1900, z: 1000 }, radius: 159.5, worldScale: WORLD_SCALE,
    loot: { iron_ore: 5 }, lootText: 'You pry loose iron fittings from the old siege engine (+5 iron ore).',
    ambience: 'ruins',
  },
  {
    id: 'template-05', name: 'The Rival Castle',
    blurb: "A neighboring lord's keep — banners raised, gates shut tight. Not one to besiege lightly. Yet.",
    thumb: '/assets/worlds/thumbs/template-05.png', model: '/assets/worlds/template-05.glb', middle: [1588.205, 99.113, 531.093],
    origin: { x: 2200, z: 1000 }, radius: 117.75, worldScale: WORLD_SCALE,
    loot: { gold: 8 }, lootText: 'A merchant passing the gatehouse trades you a few coins for news (+8 gold).',
  },
  {
    id: 'template-06', name: 'The Sister Keep',
    blurb: 'A second stronghold watches over a green valley from a respectful distance.',
    thumb: '/assets/worlds/thumbs/template-06.png', model: '/assets/worlds/template-06.glb', middle: [898.674, 111.696, 524.694],
    origin: { x: 2500, z: 1000 }, radius: 105, worldScale: WORLD_SCALE,
    loot: { stone: 8 }, lootText: 'Loose quarried stone litters the roadside (+8 stone).',
  },
  {
    id: 'template-07', name: 'The Frozen Pass',
    blurb: 'Knights once held this icy mountain pass — the exposed rock looks promising for ore.',
    thumb: '/assets/worlds/thumbs/template-07.png', model: '/assets/worlds/template-07.glb', middle: [1372.138, 197.577, 1101.77],
    origin: { x: 2800, z: 1000 }, radius: 134.5, worldScale: WORLD_SCALE, sky: 'mountains',
    loot: { iron_ore: 8 }, lootText: 'The mountain pass is rich with ore (+8 iron ore — a mining bonus!).',
    ambience: 'mountain',
  },
  {
    id: 'template-08', name: 'The Old Ruins',
    blurb: 'Weathered hills hide old foundations — good ground for scavenging.',
    thumb: '/assets/worlds/thumbs/template-08.png', model: '/assets/worlds/template-08.glb', middle: [2326.222, 26.088, 87.469],
    origin: { x: 3100, z: 1000 }, radius: 114, worldScale: WORLD_SCALE,
    loot: { stone: 6, iron_ore: 4 }, lootText: 'You dig a little loot out of the ruins (+6 stone, +4 iron ore).',
    ambience: 'ruins',
  },
  {
    id: 'template-09', name: 'The Far Meadow',
    blurb: 'An empty, peaceful meadow at the edge of the map. Nothing built here — yet.',
    thumb: '/assets/worlds/thumbs/template-09.png', model: '/assets/worlds/template-09.glb', middle: [1000, 1, 1000],
    origin: { x: 3400, z: 1000 }, radius: 352,
    loot: { flowers: 5 }, lootText: 'Wildflowers grow thick and untouched (+5 flowers).',
  },
];

const WORLD_BY_ID = Object.fromEntries(WORLD_DESTINATIONS.map((d) => [d.id, d]));

/** A named place in one of the eight worlds (data/places.ts): which world, the point in it, and the way whoever is there
 *  looks. A name that world does not have is a type error. */
export function placeAt<W extends PlacedWorld>(world: W, name: keyof (typeof WORLD_PLACES)[W]): Place & { world: string } {
  const { x, z, yaw } = WORLD_PLACES[world][name] as Place;
  return { world, ...resolveDestPoint(WORLD_BY_ID[world], x, z), yaw };
}

/** every named place of a world, by its name; none in a world that has no such places */
export function placesIn(world: string): Record<string, Place> {
  const places = Object.entries((WORLD_PLACES as Record<string, Record<string, Place>>)[world] ?? {});
  return Object.fromEntries(places.map(([name, { x, z, yaw }]) => [name, { ...resolveDestPoint(WORLD_BY_ID[world], x, z), yaw }]));
}

/** where a traveller comes in, in the worlds that have such a place */
export const TEMPLATE_ARRIVAL_SPAWN: Record<string, Place> = Object.fromEntries(
  (Object.keys(WORLD_PLACES) as PlacedWorld[]).map((world) => [world, placeAt(world, 'arrival')]),
);

// The Crypt is a place like the others to walk in, but dug anew at each descent (enterDungeon) and drawn by
// DungeonScene.tsx: it has no landscape, and the travel map does not offer a journey to it.
const DUNGEON_DESTINATION: WorldDestination = {
  id: 'dungeon', name: 'The Sealed Crypt',
  blurb: 'A shifting underground ruin — no two descents are the same.',
  thumb: '', model: '',
  // past the farthest corner of any room the generator may dig
  origin: DUNGEON_ORIGIN, radius: REACH_LIMIT + 30,
  sky: null, ambience: 'silent',
};

// The arena is one too, entered by a door of its own and drawn by ArenaScene.tsx.
export const ARENA_ORIGIN = { x: -4200, z: 4200 };
export const ARENA_RADIUS = 40;

const ARENA_DESTINATION: WorldDestination = {
  id: 'arena', name: 'The Endless Arena',
  blurb: 'A sealed pit. They keep coming until you leave, or you don’t.',
  thumb: '', model: '',
  origin: ARENA_ORIGIN, radius: ARENA_RADIUS,
  ambience: 'silent',
};

// The six challenge grounds, where Richard's challenges are played (data/campaign.ts): smaller maps of the original's, at
// the scale of the homestead's meadow. Each `radius` is a little more than half its map's diagonal.
const CHALLENGE_ORIGIN = { x: -4200, z: -4200 };
const CHALLENGE_SPACING = 650; // none of the circles below meets another

// G-12a · in order: each ground after the first `requires` the one before it (Richard's challenges are played in
// turn), and the travel map shows a locked one with what opens it.
export const CHALLENGE_DESTINATIONS: WorldDestination[] = [
  {
    id: 'challenge-1', name: 'Challenge Ground I',
    blurb: 'A small warehouse play diorama — the first of six practice grounds.',
    thumb: '', model: '/assets/worlds/challenge-1.glb', middle: [292, 0, 1002.129],
    origin: { x: CHALLENGE_ORIGIN.x, z: CHALLENGE_ORIGIN.z }, radius: 175,
  },
  {
    id: 'challenge-2', name: 'Challenge Ground II',
    blurb: 'A small warehouse play diorama.',
    thumb: '', model: '/assets/worlds/challenge-2.glb', middle: [270, 0, 1000.212],
    origin: { x: CHALLENGE_ORIGIN.x + CHALLENGE_SPACING, z: CHALLENGE_ORIGIN.z }, radius: 190,
    requires: 'challenge-1',
  },
  {
    id: 'challenge-3', name: 'Challenge Ground III',
    blurb: 'A small warehouse play diorama.',
    thumb: '', model: '/assets/worlds/challenge-3.glb', middle: [310.734, 0, 990.212],
    origin: { x: CHALLENGE_ORIGIN.x + CHALLENGE_SPACING * 2, z: CHALLENGE_ORIGIN.z }, radius: 185,
    requires: 'challenge-2',
  },
  {
    id: 'challenge-4', name: 'Challenge Ground IV',
    blurb: 'A small warehouse play diorama.',
    thumb: '', model: '/assets/worlds/challenge-4.glb', middle: [242.15, 0, 959.262],
    origin: { x: CHALLENGE_ORIGIN.x + CHALLENGE_SPACING * 3, z: CHALLENGE_ORIGIN.z }, radius: 235,
    requires: 'challenge-3',
  },
  {
    id: 'challenge-5', name: 'Challenge Ground V',
    blurb: 'A small warehouse play diorama.',
    thumb: '', model: '/assets/worlds/challenge-5.glb', middle: [511.432, 0, 908.853],
    origin: { x: CHALLENGE_ORIGIN.x + CHALLENGE_SPACING * 4, z: CHALLENGE_ORIGIN.z }, radius: 260,
    requires: 'challenge-4',
  },
  {
    id: 'challenge-6', name: 'Challenge Ground VI',
    blurb: 'A small warehouse play diorama — the last of six practice grounds.',
    thumb: '', model: '/assets/worlds/challenge-6.glb', middle: [511.432, 0, 1000.212],
    origin: { x: CHALLENGE_ORIGIN.x + CHALLENGE_SPACING * 5, z: CHALLENGE_ORIGIN.z }, radius: 235,
    requires: 'challenge-5',
  },
];

export const WORLD_DESTINATION_BY_ID: Record<string, WorldDestination> =
  Object.fromEntries([...WORLD_DESTINATIONS, DUNGEON_DESTINATION, ARENA_DESTINATION, ...CHALLENGE_DESTINATIONS].map((d) => [d.id, d]));

/** The destinations whose buildings, people and dressing are drawn in a group at their `origin` (DestinationScope.tsx), and
 *  so in small numbers: out there the graphics card counts in steps of a quarter of a millimetre. Nothing can be claimed or
 *  built in the Crypt and the arena, and the Far Meadow is the homestead's own. */
export const SCOPED_DESTINATIONS = new Set<string>([
  'template-01', 'template-02', 'template-03', 'template-04',
  'template-05', 'template-06', 'template-07', 'template-08',
  'challenge-1', 'challenge-2', 'challenge-3',
  'challenge-4', 'challenge-5', 'challenge-6',
]);
