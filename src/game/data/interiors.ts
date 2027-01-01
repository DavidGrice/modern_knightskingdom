// Generalised interiors (2026-07-30): KeepInteriorRoom.tsx was a one-off,
// hand-placed room built specifically for the Grand Keep's great hall. This
// is the reusable version of that same pattern — sealed room, teleport in
// and out (no walk-through door, so it can never be stumbled into from
// outside), one door prompt — so any buildable type can offer an enterable
// interior by adding one entry here instead of a bespoke component.
//
// A room is all data: what stands in it is a list of things set down (data/dressing.ts), about its middle, the door on the
// north side of it (-z).
import { SOUTH } from '../facing';
import type { PlacedBuilding, Villager } from '../types';
import { sizeFor } from './buildables';
import { MADE, MODELS, type SetDown } from './dressing';
import { HUT_DOOR, INFIRMARY_DOOR, STABLE_DOOR, TAVERN_DOOR } from './farmBuilds';
import { CHAPEL_DOOR, MILL_DOOR } from './landmarkBuilds';
import { GREAT_CHURCH_DOOR } from './cityBuilds';
import { COTTAGE_DOOR, townHouse, TOWN_HOUSES } from './townBuilds';
import { KEEP_CHEST_POS, KEEP_ENTER_RANGE, KEEP_INTERIOR, KEEP_THRONE_POS, PLAYER_RADIUS } from './world';
import { hashId } from '@/lib/rng';

export interface InteriorDef {
  /** matches PlacedBuilding.type */
  buildingType: string;
  /** the long form: "You step into {name}." */
  name: string;
  /** the short form: "Enter {doorLabel}" / "Leave {doorLabel}" */
  doorLabel: string;
  halfX: number;
  halfZ: number;
  height: number;
  /** how near the middle of the building its door is offered */
  enterRange: number;
  /** where the door is, from the middle of the building's foot, if something else is to be done there: whoever looks at the
   *  door means the door */
  door?: { x: number; y: number; z: number };
  /** its door is at its back: the front of a tower looks out of the castle that it stands in the wall of */
  behind?: true;
  /** the village runs in here when it rains (ai/actions/takeShelter.ts) */
  shelter?: true;
  furniture: SetDown[];
  /** so far in, bars go from wall to wall (z), and whoever is locked up here is behind them */
  bars?: number;
  /** where they stand, in a room so small that they would hide one another else (indoors.ts's cellSpots) */
  cell?: { x: number; z: number }[];
  /** the light there is in it besides its torches' */
  glow: { color: string; intensity: number };
}

/** How far the faces of a room's walls are out from its halfX and halfZ (metres). Whoever is in it comes no nearer to them
 *  than KEEP_OFF_WALLS inside halfX and halfZ. */
export const WALLS_OUT = 0.4;
export const KEEP_OFF_WALLS = 0.6;

/** a door is offered to whoever stands before any side of the building: as near its middle as its walls let them come, and
 *  an arm's length more */
export const beforeIt = (type: string): number => Math.max(...sizeFor(type, 0)) / 2 + PLAYER_RADIUS + 0.35;

const QUARTER = Math.PI / 2;
const [BARS_WIDE, BARS_HIGH] = MADE.lattice, DOOR_WIDE = MADE.barredDoor[0];
/** A wall of bars across a room at `z` with a door in it: so many panels to the west of the door, and so many to the east. The
 *  room has to be as wide (`roomBehind`) and as high (BEHIND_BARS). */
function wallOfBars(z: number, west: number, east: number): SetDown[] {
  const left = -((west + east) * BARS_WIDE + DOOR_WIDE) / 2, door = left + west * BARS_WIDE + DOOR_WIDE / 2;
  const panels = Array.from({ length: west + east }, (_, i) => left + (i + 0.5) * BARS_WIDE + (i < west ? 0 : DOOR_WIDE));
  return [{ what: 'barredDoor', x: door, z }, ...panels.flatMap((x) => Array.from({ length: PANELS_UP }, (_, i): SetDown => ({ what: 'lattice', x, z, y: i * BARS_HIGH })))];
}
const PANELS_UP = 4, BEHIND_BARS = PANELS_UP * BARS_HIGH + 0.02;
/** half the width of a room that such a wall closes */
const roomBehind = (panels: number): number => (panels * BARS_WIDE + DOOR_WIDE) / 2 - WALLS_OUT;
const LID = MADE.table[1];
const ON_A_CRATE = MODELS.crate.size[1];
const ON_A_BARREL = MODELS.barrel.size[1];

/** where the throne and the treasure stand in the great hall, from its middle: what is to be done at them is offered there
 *  (interaction/findTarget.ts) */
const [KEEP_THRONE, KEEP_CHEST] = [KEEP_THRONE_POS, KEEP_CHEST_POS].map(({ x, z }) => ({ x: x - KEEP_INTERIOR.x, z: z - KEEP_INTERIOR.z }));

/** where one keeps watch in a chapel, from the middle of its room */
export const ALTAR = { x: 0, z: 2.1 };

/** a cottage: a room with a hearth on the side that its chimney is on, a table, and a bed of straw in the corner */
const cottage = (buildingType: string, name: string, doorLabel: string): InteriorDef => ({
  buildingType, name, doorLabel, halfX: 2.6, halfZ: 2.8, height: 3,
  enterRange: beforeIt(buildingType), door: COTTAGE_DOOR, shelter: true,
  glow: { color: '#ffdca6', intensity: 0.5 },
  furniture: [
    { what: 'pallet', x: 2.47, z: 2.14, yaw: Math.PI },
    { what: 'fireplace', x: -3 + MADE.fireplace[2] / 2, z: 0.6, yaw: QUARTER },
    { what: 'chest', x: 0.9, z: 2.82, yaw: QUARTER },
    { what: 'table', x: 2.3, z: -0.6 },
    { what: 'goblet', x: 2.4, z: -1, y: LID },
    { what: 'goblet', x: 2.2, z: -0.1, y: LID },
    { what: 'barrel', x: 2.6, z: -2.8 },
    { what: 'crate', x: -2.3, z: -2.4, yaw: 0.05 },
  ],
});

export const INTERIORS: Record<string, InteriorDef> = {
  keep: {
    buildingType: 'keep', name: 'the great hall of your keep', doorLabel: 'the Keep',
    halfX: KEEP_INTERIOR.halfX, halfZ: KEEP_INTERIOR.halfZ, height: 8.4,
    enterRange: KEEP_ENTER_RANGE,
    glow: { color: '#ffd9a8', intensity: 0.55 },
    furniture: [
      // the pillars, and between them the floor (components/world/GreatHall.tsx)
      ...[-10.5, -3.5, 3.5, 10.5].flatMap((z) => [-1, 1].map((side): SetDown => ({ what: 'pillar', x: side * 9.8, z, yaw: -side * QUARTER }))),
      // the throne on its steps across from the door (over it and beside it hang the shield and the pictures: brickwork/hallWalls.ts)
      { what: 'greatDais', x: 0, z: KEEP_INTERIOR.halfZ + WALLS_OUT - MADE.greatDais[2] / 2, yaw: Math.PI },
      { what: 'throne', ...KEEP_THRONE, y: MADE.greatDais[1], yaw: Math.PI },
      ...[-10.5, -3.5, 3.5].flatMap((z) => [-1, 1].map((side): SetDown => ({ what: 'torch', x: side * 8.75, z }))),
      { what: 'torch', x: -4.4, z: 11.9, y: MADE.greatDais[1] / 3 },
      { what: 'torch', x: 4.4, z: 11.9, y: MADE.greatDais[1] / 3 },
      // the treasure beside them, and in the corner across a table laid for four
      { what: 'chest', ...KEEP_CHEST, yaw: QUARTER },
      { what: 'table', x: -7.6, z: 7.4 },
      { what: 'bench', x: -8.5, z: 7.4 },
      { what: 'bench', x: -6.7, z: 7.4 },
      { what: 'goblet', x: -7.85, z: 6.6, y: LID },
      { what: 'goblet', x: -7.35, z: 7, y: LID },
      { what: 'goblet', x: -7.85, z: 7.9, y: LID },
      { what: 'goblet', x: -7.35, z: 8.3, y: LID },
      { what: 'weaponRail', x: 9.9, z: 7.4, yaw: -QUARTER },
    ],
  },
  stable: {
    buildingType: 'stable', name: 'the stable', doorLabel: 'the Stable',
    halfX: 3, halfZ: 3.6, height: 3,
    enterRange: beforeIt('stable'), door: STABLE_DOOR, shelter: true,
    glow: { color: '#fff2d8', intensity: 0.4 },
    furniture: [
      { what: 'hay', x: -2.8, z: 3.4 },
      { what: 'hay', x: -2.75, z: 2.3, yaw: 0.1 },
      { what: 'hay', x: -1.6, z: 3.4 },
      { what: 'hay', x: -2.2, z: 3.4, y: MADE.hay[1], yaw: 0.05 },
      { what: 'toolRail', x: 3, z: 1.2, yaw: -QUARTER },
      { what: 'barrel', x: 3, z: 3.5 },
    ],
  },
  // where one of your people lives (game/beds.ts): they sleep on the straw
  hut: {
    buildingType: 'hut', name: 'the hut', doorLabel: 'the Hut',
    halfX: 1.7, halfZ: 1.8, height: 2.6,
    enterRange: beforeIt('hut'), door: HUT_DOOR, shelter: true,
    glow: { color: '#ffdca6', intensity: 0.45 },
    furniture: [
      { what: 'pallet', x: 1.57, z: 1.14, yaw: Math.PI },
      // a chest for what they own, a crate for a table with a cup on it, and a barrel by the door
      { what: 'chest', x: 0.12, z: 1.82, yaw: QUARTER },
      { what: 'crate', x: -1.54, z: 1.45 },
      { what: 'goblet', x: -1.4, z: 1.2, y: ON_A_CRATE },
      { what: 'barrel', x: -1.72, z: -1.8 },
    ],
  },
  cottage: cottage('cottage', 'the cottage', 'the Cottage'),
  stone_cottage: cottage('stone_cottage', 'the stone cottage', 'the Cottage'),
  harbor_house: cottage('harbor_house', 'the harbor house', 'the Harbor House'),
  watermill: { ...cottage('watermill', 'the water mill', 'the Water Mill'), shelter: undefined },
  ...Object.fromEntries(Object.keys(TOWN_HOUSES).map((color) => [townHouse(color), cottage(townHouse(color), `the ${color.toLowerCase()} town house`, 'the Town House')])),
  // where the village has its supper and spends the evening (game/tavern.ts), at two long tables. The hearth is on the side that
  // the chimney is on
  tavern: {
    buildingType: 'tavern', name: 'the tavern', doorLabel: 'the Tavern',
    halfX: 4.1, halfZ: 4.2, height: 3.3,
    enterRange: beforeIt('tavern'), door: TAVERN_DOOR, shelter: true,
    glow: { color: '#ffd9a0', intensity: 0.5 },
    furniture: [
      { what: 'longTable', x: -2.3, z: -0.9 },
      { what: 'longTable', x: 2.3, z: -0.9 },
      { what: 'bar', x: 0.9, z: 2.45, yaw: Math.PI },
      { what: 'goblet', x: 0.1, z: 2.5, y: MADE.bar[1] },
      { what: 'goblet', x: 0.5, z: 2.35, y: MADE.bar[1] },
      { what: 'goblet', x: 1.9, z: 2.45, y: MADE.bar[1] },
      { what: 'fireplace', x: -4.5 + MADE.fireplace[2] / 2, z: 2.7, yaw: QUARTER },
      { what: 'barrel', x: 0.5, z: 4.15 },
      { what: 'barrel', x: 1.22, z: 4.15 },
      { what: 'barrel', x: 1.94, z: 4.15 },
      { what: 'barrel', x: 0.86, z: 4.15, y: ON_A_BARREL },
      { what: 'barrel', x: 1.58, z: 4.15, y: ON_A_BARREL },
      { what: 'crate', x: 3.85, z: 3.75 },
      { what: 'torch', x: 4.25, z: 2.4 },
      { what: 'torch', x: 4.25, z: -4.35 },
    ],
  },
  // where the wounded are looked after (game/infirmary.ts): beds along one wall, and what the healer needs along the other
  infirmary: {
    buildingType: 'infirmary', name: 'the infirmary', doorLabel: 'the Infirmary',
    halfX: 2.6, halfZ: 2.8, height: 2.6,
    enterRange: beforeIt('infirmary'), door: INFIRMARY_DOOR, shelter: true,
    glow: { color: '#fff2d8', intensity: 0.5 },
    furniture: [
      ...[-1.7, 0.4, 2.5].map((z): SetDown => ({ what: 'pallet', x: -1.95, z, yaw: QUARTER })),
      { what: 'table', x: 2.3, z: 0.6 },
      { what: 'goblet', x: 2.1, z: 0.1, y: LID },
      { what: 'goblet', x: 2.4, z: 0.5, y: LID },
      { what: 'goblet', x: 2.2, z: 1.2, y: LID },
      { what: 'barrel', x: 2.62, z: 2.85 },
      { what: 'crate', x: 2.4, z: -1.9, yaw: 0.05 },
      { what: 'torch', x: 0.3, z: 2.95 },
    ],
  },
  // benches to either side, and before them the place where one kneels to keep watch, between two lights (game/chapel.ts)
  chapel: {
    buildingType: 'chapel', name: 'the chapel', doorLabel: 'the Chapel',
    halfX: 2.8, halfZ: 4, height: 4.2,
    enterRange: beforeIt('chapel'), door: CHAPEL_DOOR, shelter: true,
    glow: { color: '#e9ecff', intensity: 0.5 },
    furniture: [
      ...[-1.6, 0.1].flatMap((z) => [-1, 1].map((side): SetDown => ({ what: 'bench', x: side * 1.75, z, yaw: QUARTER }))),
      { what: 'table', x: 0, z: ALTAR.z + 1.3, yaw: QUARTER },
      { what: 'goblet', x: 0, z: ALTAR.z + 1.3, y: LID },
      { what: 'torch', x: -1.6, z: ALTAR.z + 1.3 },
      { what: 'torch', x: 1.6, z: ALTAR.z + 1.3 },
    ],
  },
  // the same, as long and as high again
  great_church: {
    buildingType: 'great_church', name: 'the great church', doorLabel: 'the Great Church',
    halfX: 4, halfZ: 7, height: 6.4,
    enterRange: beforeIt('great_church'), door: GREAT_CHURCH_DOOR, shelter: true,
    glow: { color: '#e9ecff', intensity: 0.6 },
    furniture: [
      ...[-4.4, -2.7, -1, 0.7].flatMap((z) => [-1, 1].map((side): SetDown => ({ what: 'bench', x: side * 2, z, yaw: QUARTER }))),
      { what: 'table', x: 0, z: 5.2, yaw: QUARTER },
      { what: 'goblet', x: 0, z: 5.2, y: LID },
      ...[-1, 1].flatMap((side): SetDown[] => [{ what: 'torch', x: side * 1.6, z: 5.2 }, { what: 'torch', x: side * 3.6, z: 6.5 }, { what: 'torch', x: side * 3.6, z: -6.5 }]),
    ],
  },
  // the millstones under their shaft, and what is to be ground and what has been
  windmill: {
    buildingType: 'windmill', name: 'the mill', doorLabel: 'the Windmill',
    halfX: 2.3, halfZ: 2.4, height: 2.6,
    enterRange: beforeIt('windmill'), door: MILL_DOOR, shelter: true,
    glow: { color: '#fff2d8', intensity: 0.45 },
    furniture: [
      { what: 'millstones', x: 0.4, z: 1.2 },
      { what: 'crate', x: -2.1, z: 1.9, yaw: 0.04 },
      { what: 'crate', x: -2.12, z: 1.95, y: ON_A_CRATE, yaw: -0.05 },
      { what: 'barrel', x: -2.3, z: 0.5 },
      { what: 'barrel', x: 2.3, z: 2.4 },
      { what: 'barrel', x: 2.32, z: -2.3 },
      { what: 'torch', x: -2.45, z: -2.55 },
    ],
  },
  // (No room for the forge, whose own "Use the Forge" is offered after the doors in findTarget.ts and would never be again,
  // nor for the market stall, whose trade would tie with its door.)
  storehouse: {
    buildingType: 'storehouse', name: 'the storehouse', doorLabel: 'the Storehouse',
    halfX: 2.2, halfZ: 2.8, height: 2.6,
    enterRange: beforeIt('storehouse'), shelter: true,
    glow: { color: '#fff2d8', intensity: 0.4 },
    furniture: [
      // crates along one wall, two high in places
      { what: 'crate', x: -2.05, z: -2.4 },
      { what: 'crate', x: -2.02, z: -0.95, yaw: 0.04 },
      { what: 'crate', x: -2.05, z: 0.5 },
      { what: 'crate', x: -2.02, z: 1.95, yaw: -0.04 },
      { what: 'crate', x: -2.05, z: -0.9, y: ON_A_CRATE, yaw: -0.03 },
      { what: 'crate', x: -2.03, z: 2, y: ON_A_CRATE, yaw: 0.05 },
      // barrels along the other, and the chest what comes in is counted into
      { what: 'chest', x: 2.2, z: -1.7 },
      { what: 'barrel', x: 2.22, z: 0.6 },
      { what: 'barrel', x: 2.22, z: 1.33 },
      { what: 'barrel', x: 2.22, z: 2.06 },
      { what: 'barrel', x: 2.22, z: 2.8 },
      { what: 'barrel', x: 1.48, z: 2.8 },
      { what: 'barrel', x: 2.22, z: 1.7, y: ON_A_BARREL },
      { what: 'barrel', x: 2.2, z: 2.5, y: ON_A_BARREL },
    ],
  },
  'oc6094-2': {
    buildingType: 'oc6094-2', name: 'a small, narrow cell', doorLabel: 'the Jail Cell',
    halfX: 1.6, halfZ: 1.8, height: 3,
    enterRange: beforeIt('oc6094-2'),
    glow: { color: '#cfc7b0', intensity: 0.32 },
    // a door of bars, half in the wall it closes, and straw to sleep on
    furniture: [
      { what: 'barredDoor', x: 0, z: -2.1 },
      { what: 'pallet', x: 1.45, z: 1.15 },
    ],
    cell: [{ x: 0.3, z: 1.25 }, { x: 0.95, z: 0.3 }, { x: -1.05, z: 0.1 }, { x: 1.05, z: -0.6 }],
  },
  // the player's own of Richard's making, and the tower: whoever comes in stands before the bars, and the prisoners behind them
  c6_jail: {
    buildingType: 'c6_jail', name: "Richard's Jail", doorLabel: "Richard's Jail",
    halfX: roomBehind(2), halfZ: 2.6, height: BEHIND_BARS,
    enterRange: beforeIt('c6_jail'),
    glow: { color: '#d8cdb0', intensity: 0.36 },
    bars: 1.1,
    furniture: [
      ...wallOfBars(1.1, 1, 1),
      { what: 'pallet', x: -1.35, z: 2.4, yaw: QUARTER },
      { what: 'torch', x: 1.85, z: -2.35 },
      { what: 'barrel', x: -2, z: -2.5 },
    ],
  },
  oc6094b5: {
    buildingType: 'oc6094b5', name: 'the guard room of the Jail Tower', doorLabel: 'the Jail Tower',
    halfX: roomBehind(3), halfZ: 2.8, height: BEHIND_BARS,
    enterRange: beforeIt('oc6094b5'),
    glow: { color: '#d8cdb0', intensity: 0.4 },
    bars: 1.3,
    furniture: [
      ...wallOfBars(1.3, 1, 2),
      { what: 'pallet', x: -2.1, z: 2.5, yaw: QUARTER },
      { what: 'pallet', x: 2.1, z: 2.5, yaw: QUARTER },
      { what: 'torch', x: -2.55, z: -2.55 },
      { what: 'weaponRail', x: 2.1, z: -2.75 },
      { what: 'barrel', x: 2.8, z: 0.7 },
      { what: 'crate', x: 2.55, z: -0.5, yaw: 0.05 },
    ],
  },
  tower: {
    buildingType: 'tower', name: "the watch tower's guard room", doorLabel: 'the Watch Tower',
    halfX: 1.6, halfZ: 1.6, height: 3,
    enterRange: beforeIt('tower'), behind: true, shelter: true,
    glow: { color: '#ffe2b0', intensity: 0.38 },
    furniture: [
      { what: 'weaponRail', x: -0.9, z: 1.65, yaw: Math.PI },
      { what: 'barrel', x: 1.6, z: 1.6 },
      { what: 'torch', x: 1.75, z: -1.75 },
    ],
  },
  oc6098b3: {
    buildingType: 'oc6098b3', name: 'the small treasure vault', doorLabel: 'the Jewel Tower',
    halfX: 1.6, halfZ: 1.6, height: 3,
    enterRange: beforeIt('oc6098b3'),
    glow: { color: '#ffd9a8', intensity: 0.5 },
    furniture: [
      { what: 'chest', x: 0.7, z: 1.6, yaw: QUARTER },
      { what: 'chest', x: 1.6, z: 0.1, yaw: 0.05 },
      { what: 'goblet', x: -0.55, z: 1.75 },
      { what: 'goblet', x: -1.7, z: 0.9 },
      { what: 'gem', x: -1.6, z: 1.7 },
      { what: 'gem', x: -1.13, z: 1.75, yaw: 0.6 },
      { what: 'gem', x: 0.95, z: 1.02, yaw: 0.3 },
    ],
  },
};

/** what somebody's own home is called */
export const NAMED: Readonly<Record<string, string>> = { hut: 'Hut', cottage: 'Cottage', stone_cottage: 'Cottage', harbor_house: 'House', ...Object.fromEntries(Object.keys(TOWN_HOUSES).map((color) => [townHouse(color), 'House'])) };

/** what the door of a building is called: by whoever lives there, if somebody does */
export function doorLabelOf({ type, owner }: PlacedBuilding, villagers: readonly Villager[]): string {
  const theirs = owner && NAMED[type] && villagers.find((v) => v.id === owner);
  return theirs ? `${theirs.name}'s ${NAMED[type]}` : INTERIORS[type].doorLabel;
}

const POCKET_BASE_X = 85;
const POCKET_BASE_Z = 140;
const POCKET_SPACING = 20;
const POCKET_SLOTS = 20;

/** Where this interior's own sealed room actually lives in world space. The
 *  Keep keeps its long-established fixed spot (KEEP_INTERIOR, world.ts) —
 *  there is only ever one. Every other building gets a deterministic slot
 *  along the same "empty corner of the map" strip instead: harmless even if
 *  two different buildings hash to the same slot, since only the ONE
 *  currently-entered interior ever renders its room — an idle pocket is
 *  just more empty field, indistinguishable from any other. */
export function pocketFor(buildingType: string, buildingId: string): { x: number; z: number } {
  if (buildingType === 'keep') return { x: KEEP_INTERIOR.x, z: KEEP_INTERIOR.z };
  const slot = hashId(buildingId) % POCKET_SLOTS;
  return { x: POCKET_BASE_X + (slot + 1) * POCKET_SPACING, z: POCKET_BASE_Z };
}

/** Whether a spot is between the walls of the room `interior`, the id of the building it is in. */
export function inRoom(interior: string, buildings: readonly PlacedBuilding[], { x, z }: { x: number; z: number }): boolean {
  const building = buildings.find((b) => b.id === interior), def = building && INTERIORS[building.type];
  if (!def) return false;
  const middle = pocketFor(building.type, building.id);
  return Math.abs(x - middle.x) <= def.halfX + WALLS_OUT && Math.abs(z - middle.z) <= def.halfZ + WALLS_OUT;
}

/** how far in from the door whoever comes in finds himself (metres): in a small room, half way to its middle */
const WELL_IN = 2;

/** just inside the door, which is on every room's north side, facing further into the room */
export function enterSpawnFor(def: InteriorDef, pocket: { x: number; z: number }) {
  return { x: pocket.x, z: pocket.z - (def.halfZ - Math.min(WELL_IN, def.halfZ / 2)), yaw: SOUTH };
}
