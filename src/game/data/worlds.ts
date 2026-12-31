// The places one can go to: the realm's worlds, those the game has laid itself, the Crypt, the arena and the six challenge
// grounds.
//
// The worlds are the original game's own maps, each a landscape in one file with everything that stood on it
// (game/templateBake.ts makes one ready to be drawn). They, and the places the game has laid, stand round the homestead on one
// map (realm/plan.ts), and one walks from the one to the other. The Crypt, the arena and the challenge grounds lie far off from
// all of that, side by side in the same space. `origin` is where the middle of a place comes to lie, so to be taken there is no
// more than to be put down there: the travel map (TravelWindow.tsx) does so.
//
// The worlds with a place to arrive are open: one can walk as far as their land goes (playerPhysics/collide.ts).
// Everywhere else it is `radius` round the origin.
import { wildPlace } from '../wilds';
import { WORLD_SCALE } from '@/lib/scale';
import { yawTo } from '../facing';
import type { ItemId } from '../types';
import { DUNGEON_ORIGIN, REACH_LIMIT } from '../dungeon';
import { LOTS, turned, yawTurned, type RealmPlace } from '../realm/plan';
import { WORLD_PLACES, type Place, type PlacedWorld } from './places';

/** Metres to one unit of a landscape's file, where its destination says nothing else (`worldScale`). The homestead's
 *  meadow is drawn at it, and all that is there was laid out to it. */
export const TEMPLATE_WORLD_SCALE = 0.32;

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
  /** how many quarters its landscape is turned there, clockwise as the map is seen: none where it is left out */
  quarters?: number;
  radius: number;
  loot?: Partial<Record<ItemId, number>>;
  lootText?: string;
  /** metres to one unit of its landscape's file; TEMPLATE_WORLD_SCALE where it is left out */
  worldScale?: number;
  /** null under the ground: there is no sky */
  sky?: null;
  /** what is heard there (lib/ambience.ts), and whether wild falcons and bats are about (Wildlife.tsx); 'meadow' where it
   *  is left out */
  ambience?: 'meadow' | 'mountain' | 'ruins' | 'silent';
  /** G-12a · the challenge ground this one needs passed first (data/campaign.ts's destinationOpen, which also keeps a
   *  ground open to a save that has been there or has progress there). Absent = always open. */
  requires?: string;
}

/** A point of a destination's landscape (`localX`, `localZ`: its own units, from its middle) as a point of the world. */
export function resolveDestPoint(dest: Pick<WorldDestination, 'origin' | 'quarters' | 'worldScale'>, localX: number, localZ: number): { x: number; z: number } {
  const scale = dest.worldScale ?? TEMPLATE_WORLD_SCALE, { x, z } = turned({ x: localX, z: localZ }, dest.quarters ?? 0);
  return { x: dest.origin.x + x * scale, z: dest.origin.z + z * scale };
}

/** where a place lies in the realm, and how it is turned there */
const lotted = (place: RealmPlace): Pick<WorldDestination, 'origin' | 'quarters'> => {
  const { x, z, quarters } = LOTS[place];
  return { origin: { x, z }, ...(quarters && { quarters }) };
};

export const WORLD_DESTINATIONS: WorldDestination[] = [
  {
    id: 'template-01', name: "The King's Approach",
    blurb: "King Leo's castle, at the end of a paved road through a green valley.",
    thumb: '/assets/worlds/thumbs/template-01.png', model: '/assets/worlds/template-01.glb', middle: [1923.415, 205.578, 977.665],
    ...lotted('template-01'), radius: 105, worldScale: WORLD_SCALE,
    loot: { gold: 12 }, lootText: 'You find coins on the road to the castle (+12 gold).',
  },
  {
    id: 'template-02', name: 'The Tourney Grounds',
    blurb: 'An old field where knights ride against each other.',
    thumb: '/assets/worlds/thumbs/template-02.png', model: '/assets/worlds/template-02.glb', middle: [1370.389, 14.058, 435.913],
    ...lotted('template-02'), radius: 134.5, worldScale: WORLD_SCALE,
    loot: { plank: 4 }, lootText: 'You find good wood in a broken lance rack (+4 planks).',
  },
  {
    id: 'template-03', name: 'The River Landing',
    blurb: 'A quiet place on the river, with a dock for boats and carts.',
    thumb: '/assets/worlds/thumbs/template-03.png', model: '/assets/worlds/template-03.glb', middle: [1648.113, 93.578, 1243.335],
    ...lotted('template-03'), radius: 128, worldScale: WORLD_SCALE,
    loot: { wood: 6, stone: 4 }, lootText: 'Somebody left goods on the dock, and you may have them (+6 wood, +4 stone).',
  },
  {
    id: 'template-04', name: 'The Siege Camp',
    blurb: 'An old war machine still stands here, aimed at a keep it never broke into.',
    thumb: '/assets/worlds/thumbs/template-04.png', model: '/assets/worlds/template-04.glb', middle: [1375.618, 347.916, -1436.167],
    ...lotted('template-04'), radius: 159.5, worldScale: WORLD_SCALE,
    loot: { iron_ore: 5 }, lootText: 'You take some iron from the old siege engine (+5 iron ore).',
    ambience: 'ruins',
  },
  {
    id: 'template-05', name: 'The Rival Castle',
    blurb: 'The castle of a rival lord. Its banners are up and its gates are shut.',
    thumb: '/assets/worlds/thumbs/template-05.png', model: '/assets/worlds/template-05.glb', middle: [1588.205, 99.113, 531.093],
    ...lotted('template-05'), radius: 117.75, worldScale: WORLD_SCALE,
    loot: { gold: 8 }, lootText: 'A merchant at the gatehouse gives you some coins for your news (+8 gold).',
  },
  {
    id: 'template-06', name: 'The Sister Keep',
    blurb: 'A second castle that looks out over a green valley.',
    thumb: '/assets/worlds/thumbs/template-06.png', model: '/assets/worlds/template-06.glb', middle: [898.674, 111.696, 524.694],
    ...lotted('template-06'), radius: 105, worldScale: WORLD_SCALE,
    loot: { stone: 8 }, lootText: 'You pick up loose stone by the road (+8 stone).',
  },
  {
    id: 'template-07', name: 'The Frozen Pass',
    blurb: 'Knights once guarded this icy mountain pass. There is ore in its rocks.',
    thumb: '/assets/worlds/thumbs/template-07.png', model: '/assets/worlds/template-07.glb', middle: [1372.138, 197.577, 1101.77],
    ...lotted('template-07'), radius: 134.5, worldScale: WORLD_SCALE,
    loot: { iron_ore: 8 }, lootText: 'You find plenty of ore in the rocks (+8 iron ore).',
    ambience: 'mountain',
  },
  {
    id: 'template-08', name: 'The Old Ruins',
    blurb: 'Old foundations lie hidden in these hills. It is a good place to search.',
    thumb: '/assets/worlds/thumbs/template-08.png', model: '/assets/worlds/template-08.glb', middle: [2326.222, 26.088, 87.469],
    ...lotted('template-08'), radius: 114, worldScale: WORLD_SCALE,
    loot: { stone: 6, iron_ore: 4 }, lootText: 'You dig in the ruins and find something useful (+6 stone, +4 iron ore).',
    ambience: 'ruins',
  },
  {
    id: 'template-09', name: 'The Far Meadow',
    blurb: 'A quiet, empty meadow at the edge of the map. Nobody has built here yet.',
    thumb: '/assets/worlds/thumbs/template-09.png', model: '/assets/worlds/template-09.glb', middle: [1000, 1, 1000],
    origin: { x: 3400, z: 1000 }, radius: 352,
    loot: { flowers: 5 }, lootText: 'You pick some of the wildflowers (+5 wildflowers).',
  },
];

/** The places that no original has. They are laid of its bricks in code (game/gardens/, game/deeps/) and drawn by
 *  components/places/, each on land of its own that is worked out too, so they have neither a file nor a picture (what the
 *  travel map shows of one, the game draws itself). `arrival`: where a traveller comes in, in metres from the middle. They
 *  are open as the eight worlds are, but nobody's to claim or to settle in. */
export const OWN_DESTINATIONS: readonly (WorldDestination & { arrival: Place })[] = [
  {
    id: 'queens-gardens', name: "The Queen's Gardens",
    blurb: 'Tall hedges, a fountain, and a maze that is different every day. Can you find the King in the middle?',
    thumb: '', model: '', ...lotted('queens-gardens'), radius: 190, arrival: { x: 8.5, z: 78, yaw: yawTo({ x: 8.5, z: 78 }, { x: 0, z: 52 }) },
    loot: { flowers: 6 }, lootText: 'The Queen lets every guest pick a bunch of flowers (+6 wildflowers).',
  },
  {
    id: 'jewel-deeps', name: 'The Jewel Deeps',
    blurb: 'An old quarry in the hills. The mine behind it goes down to a lake, and to crystals as tall as a house.',
    thumb: '', model: '', ...lotted('jewel-deeps'), radius: 190, arrival: { x: 3.5, z: 52.5, yaw: yawTo({ x: 3.5, z: 52.5 }, { x: -8, z: 0 }) },
    loot: { iron_ore: 6 }, lootText: 'You find some ore in an empty cart (+6 iron ore).',
  },
  {
    id: 'builders-field', name: "Builders' Field",
    blurb: 'The First Builders were giants, they say, and left their bricks lying in this meadow. Three stone tables hold their riddles.',
    thumb: '', model: '', ...lotted('builders-field'), radius: 160, arrival: wildPlace('builders-field')!.arrival,
    loot: { stone: 8 }, lootText: 'You pick up a few good stones among the giant bricks (+8 stone).',
  },
  {
    id: 'barrow-moor', name: 'The Barrow Moor',
    blurb: 'Mist, black pools, and an abbey that has lost its roof. Behind it is the door of the Crypt. By night there are lights out there.',
    thumb: '', model: '', ...lotted('barrow-moor'), radius: 190, arrival: wildPlace('barrow-moor')!.arrival, ambience: 'ruins',
    loot: { herb: 6 }, lootText: 'You find herbs that only grow on a moor (+6 herbs).',
  },
  {
    id: 'hollow-wood', name: 'The Hollow Wood',
    blurb: 'A village up in the trees, with bridges from one to the next. In the hollow below, archers find out who is the best of them.',
    thumb: '', model: '', ...lotted('hollow-wood'), radius: 160, arrival: wildPlace('hollow-wood')!.arrival,
    loot: { wood: 8 }, lootText: 'You pick up good branches on the way (+8 wood).',
  },
  {
    id: 'amber-coast', name: 'The Amber Coast',
    blurb: 'A long beach with palms and warm water. A ship lies aground there, and every morning there is amber at the edge of the sea.',
    thumb: '', model: '', ...lotted('amber-coast'), radius: 190, arrival: wildPlace('amber-coast')!.arrival,
    loot: { fish: 3 }, lootText: 'You catch a few fish in the shallows on the way (+3 fish).',
  },
  {
    id: 'lantern-harbor', name: 'The Lantern Harbor',
    blurb: 'A town at the mouth of the river, with ships at its pier and lanterns all along the water at night. Its traders pay well.',
    thumb: '', model: '', ...lotted('lantern-harbor'), radius: 190, arrival: wildPlace('lantern-harbor')!.arrival,
    loot: { plank: 4 }, lootText: 'You are given some good planks for a hand with the ropes (+4 planks).',
  },
  {
    id: 'ember-isle', name: 'The Ember Isle',
    blurb: 'Black rock in the sea, and a mountain full of fire. No road goes there, only the ferry from the Lantern Harbor. A dragon sleeps there.',
    thumb: '', model: '', ...lotted('ember-isle'), radius: 220, arrival: wildPlace('ember-isle')!.arrival,
    loot: { iron_ore: 4 }, lootText: 'You pick up some heavy black stones with iron in them (+4 iron ore).',
  },
];
const OWN = new Set(OWN_DESTINATIONS.map(({ id }) => id));
/** whether `destination` is one of those */
export const isOwnPlace = (destination: string): boolean => OWN.has(destination);

const WORLD_BY_ID = Object.fromEntries(WORLD_DESTINATIONS.map((d) => [d.id, d]));

/** how the landscape of a place is turned, and with it whatever was set out about a spot of it as the original's map lies: as
 *  three turns things (rotation.y) */
export const turnOf = (place: string): number => yawTurned(0, WORLD_DESTINATION_BY_ID[place]?.quarters ?? 0);

/** A named place in one of the eight worlds (data/places.ts): which world, the point in it, and the way whoever is there
 *  looks. A name that world does not have is a type error. */
export function placeAt<W extends PlacedWorld>(world: W, name: keyof (typeof WORLD_PLACES)[W]): Place & { world: string } {
  const { x, z, yaw } = WORLD_PLACES[world][name] as Place, dest = WORLD_BY_ID[world];
  return { world, ...resolveDestPoint(dest, x, z), yaw: yawTurned(yaw, dest.quarters ?? 0) };
}

/** every named place of a world, by its name; none in a world that has no such places */
export function placesIn(world: string): Record<string, Place> {
  const places = Object.entries((WORLD_PLACES as Record<string, Record<string, Place>>)[world] ?? {}), dest = WORLD_BY_ID[world];
  return Object.fromEntries(places.map(([name, { x, z, yaw }]) => [name, { ...resolveDestPoint(dest, x, z), yaw: yawTurned(yaw, dest.quarters ?? 0) }]));
}

/** where a traveller comes in, in the worlds that have such a place */
export const TEMPLATE_ARRIVAL_SPAWN: Record<string, Place> = Object.fromEntries([
  ...(Object.keys(WORLD_PLACES) as PlacedWorld[]).map((world) => [world, placeAt(world, 'arrival')]),
  ...OWN_DESTINATIONS.map(({ id, origin, arrival }) => [id, { x: origin.x + arrival.x, z: origin.z + arrival.z, yaw: arrival.yaw }]),
]);

/** whether `destination` is one of those: a landscape one can walk all over, as far as it goes */
export const isOpenWorld = (destination: string): boolean => destination in TEMPLATE_ARRIVAL_SPAWN;

// The Crypt is a place like the others to walk in, but dug anew at each descent (enterDungeon) and drawn by
// DungeonScene.tsx: it has no landscape, and the travel map does not offer a journey to it.
const DUNGEON_DESTINATION: WorldDestination = {
  id: 'dungeon', name: 'The Sealed Crypt',
  blurb: 'Dark halls deep under the ground. They are different every time you go down.',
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
  blurb: 'A closed ring. The foes keep coming until you leave or fall.',
  thumb: '', model: '',
  origin: ARENA_ORIGIN, radius: ARENA_RADIUS,
  ambience: 'silent',
};

// The six challenge grounds, where Richard's challenges are played (data/campaign.ts). The game lays them itself
// (game/challengeGrounds/), each a level field within hills: `radius` is how far one can walk there, every way from the middle.
const CHALLENGE_ORIGIN = { x: -4200, z: -4200 };
const CHALLENGE_SPACING = 650; // none of the circles below meets another

// G-12a · in order: each ground after the first `requires` the one before it (Richard's challenges are played in
// turn), and the travel map shows a locked one with what opens it.
export const CHALLENGE_DESTINATIONS: WorldDestination[] = [
  {
    id: 'challenge-1', name: 'Challenge Ground I',
    blurb: 'The first of the six grounds where Richard trains new knights.',
    thumb: '', model: '',
    origin: { x: CHALLENGE_ORIGIN.x, z: CHALLENGE_ORIGIN.z }, radius: 175,
  },
  {
    id: 'challenge-2', name: 'Challenge Ground II',
    blurb: 'The second of the six grounds where Richard trains new knights.',
    thumb: '', model: '',
    origin: { x: CHALLENGE_ORIGIN.x + CHALLENGE_SPACING, z: CHALLENGE_ORIGIN.z }, radius: 190,
    requires: 'challenge-1',
  },
  {
    id: 'challenge-3', name: 'Challenge Ground III',
    blurb: 'The third of the six grounds where Richard trains new knights.',
    thumb: '', model: '',
    origin: { x: CHALLENGE_ORIGIN.x + CHALLENGE_SPACING * 2, z: CHALLENGE_ORIGIN.z }, radius: 185,
    requires: 'challenge-2',
  },
  {
    id: 'challenge-4', name: 'Challenge Ground IV',
    blurb: 'The fourth of the six grounds where Richard trains new knights.',
    thumb: '', model: '',
    origin: { x: CHALLENGE_ORIGIN.x + CHALLENGE_SPACING * 3, z: CHALLENGE_ORIGIN.z }, radius: 235,
    requires: 'challenge-3',
  },
  {
    id: 'challenge-5', name: 'Challenge Ground V',
    blurb: 'The fifth of the six grounds where Richard trains new knights.',
    thumb: '', model: '',
    origin: { x: CHALLENGE_ORIGIN.x + CHALLENGE_SPACING * 4, z: CHALLENGE_ORIGIN.z }, radius: 260,
    requires: 'challenge-4',
  },
  {
    id: 'challenge-6', name: 'Challenge Ground VI',
    blurb: 'The last of the six grounds where Richard trains new knights.',
    thumb: '', model: '',
    origin: { x: CHALLENGE_ORIGIN.x + CHALLENGE_SPACING * 5, z: CHALLENGE_ORIGIN.z }, radius: 235,
    requires: 'challenge-5',
  },
];

const CHALLENGE_GROUNDS = new Set(CHALLENGE_DESTINATIONS.map(({ id }) => id));
/** whether `destination` is one of the six */
export const isChallengeGround = (destination: string | null): destination is string => destination !== null && CHALLENGE_GROUNDS.has(destination);

export const WORLD_DESTINATION_BY_ID: Record<string, WorldDestination> =
  Object.fromEntries([...WORLD_DESTINATIONS, ...OWN_DESTINATIONS, DUNGEON_DESTINATION, ARENA_DESTINATION, ...CHALLENGE_DESTINATIONS].map((d) => [d.id, d]));

/** The destinations whose buildings, people and dressing are drawn in a group at their `origin` (DestinationScope.tsx), and
 *  so in small numbers: out there the graphics card counts in steps of a quarter of a millimetre. Nothing can be claimed or
 *  built in the Crypt and the arena, and the Far Meadow is the homestead's own. */
export const SCOPED_DESTINATIONS = new Set<string>([
  'template-01', 'template-02', 'template-03', 'template-04',
  'template-05', 'template-06', 'template-07', 'template-08',
  'challenge-1', 'challenge-2', 'challenge-3',
  'challenge-4', 'challenge-5', 'challenge-6', ...OWN,
]);
