// What is built somewhere, as a map has it: each piece of the catalogue and each thing that is set out in a world by what one
// takes it for from above. What is too small to be seen there is on no map.
import { oblongPatch, type Built, type BuiltKind, type Patch, type Tree } from '@/lib/land';
import { ownToWorld } from '@/lib/math';
import { memoFor } from '@/lib/memo';
import { BUILDABLE_BY_ID, standsAt } from '../data/buildables';
import { sizeOf, type SetDown, type ThingName } from '../data/dressing';
import { KEEP_PART_BY_ID } from '../data/keep';
import { measured, type ModelFile } from '../data/modelSizes';
import { townHouse, TOWN_HOUSES } from '../data/townBuilds';
import type { Setting } from '../scenery';
import { SITE_LAYOUTS, siteSockets, siteSocketWorld, siteStands, type SocketSite } from '../sites/sites';
import { isBuilt, type PlacedBuilding } from '../types';
import { placedPlate, type Plate } from './roads';

/** `tree`: something that grows; `floor`: a plate that others stand on */
type Seen = BuiltKind | 'tree' | 'floor';

/** the pieces that have a name in the catalogue. (Its loose bricks, `gen_...`, are asked by their size: `looseBrick`.) */
export const PIECE_SEEN: Readonly<Record<string, Seen | null>> = {
  campfire: null, workbench: null, torch: null, bed: null, barrel: null, stockpile: null, quintain: null, window: null,
  weapons_rack: null, banner: null, garden_arch: null, c5_bench: null, c6_bench: null, long_table: null, oc6032b4: null,
  l248901: null, l473801: null, l394101: null, l4105278: null,
  tree: 'tree', plant: 'tree', farmplot: 'field', flowerbed: 'field', fence: 'fence', keep: 'floor',
  forge: 'house', storehouse: 'house', market_stall: 'house', stable: 'house', hut: 'house', cottage: 'house', stone_cottage: 'house', harbor_house: 'house', watermill: 'house', lighthouse: 'tower', great_church: 'house', aqueduct: 'wall', waterfall: 'field', mine: 'house', engine_yard: 'house', river: 'field', river_end: 'field', moat: 'field', quay: 'field', trade_ship: null, rowboat: null, town_fountain: 'field', lantern: null, ...Object.fromEntries(Object.keys(TOWN_HOUSES).map((color): [string, Seen] => [townHouse(color), 'house'])), tent: 'house', paddock: 'fence', swan_pond: 'field', well: null, tavern: 'house', infirmary: 'house', windmill: 'house', chapel: 'house', raven_tower: 'tower', scribes_house: 'house',
  'oc6094-2': 'house', c5_jail: 'house', c6_jail: 'house', 'oc6095-1': 'house',
  palisade: 'fence', stonewall: 'wall', mc005: 'wall', mc006: 'wall', mc008: 'wall', mc009: 'wall', mc010: 'wall', c2_wall: 'wall',
  gate: 'gate', gatehouse: 'gate', lion_gate: 'gate', gatehouse_arch: 'gate', stake_gate: 'gate', door: 'gate', 'oc6098-1': 'gate',
  tower: 'tower', mc001: 'tower', mc002: 'tower', mc003: 'tower', mc004: 'tower',
  'oc6098-3': 'tower', 'oc6098-4': 'tower', 'oc6098-5': 'tower', 'oc6098-6': 'tower',
  'oc6094-1': 'tower', oc6094b5: 'tower', oc6098b3: 'tower', oc6098b1: 'tower', oc6032b1: 'tower', oc6098b2: 'keep',
  cannon: 'engine', c3_cannon: 'engine', c4_cannon: 'engine', signal_cannon: 'engine', oc6096b4: 'engine',
  warcart: 'engine', bladecart: 'engine', c4_catapult: 'engine', oc6032b3: 'engine', oc6032b2: 'engine',
  'oc6096-4': 'engine', 'oc6096-3': 'engine', oc1289: 'engine', oc4806b2: 'engine', oc4806b3: 'engine', oc4801: 'engine',
  oc6096b3: 'engine', 'oc6096-1': 'engine', 'oc6096-5': 'engine', oc6096b5: 'bridge', town_bridge: 'bridge',
};
/** the originals of the castle's pieces are among the loose bricks as well: the plain one is the keep of a whole castle */
const ORIGINALS: Readonly<Record<string, Seen | null>> = { 'oc6098-2': 'keep', 'oc6095-2': null, oc6095b4: null, oc6095b5: 'bridge', l347100: 'tree', l606400: 'tree', l606500: 'tree' };

/** a brick this high or higher is a wall to whoever stands before it, and one that covers so much ground is seen from above */
const HIGH = 0.35, WIDE = 0.9;
function looseBrick(type: string): Seen | null {
  const name = type.slice('gen_'.length), size = BUILDABLE_BY_ID[type]?.size;
  if (name in ORIGINALS) return ORIGINALS[name];
  if (name in PIECE_SEEN) return PIECE_SEEN[name];
  return size && size[1] >= HIGH && Math.max(size[0], size[2]) >= WIDE ? 'brick' : null;
}
const seenAs = (type: string): Seen | null => PIECE_SEEN[type] ?? (type.startsWith('gen_') ? looseBrick(type) : null);

/** how far the branches of a tree reach from its stem, whose model is drawn with so many metres to its unit */
export function branchesOf(model: ModelFile, unit: number): number {
  const [wide, , deep] = measured(model);
  return (Math.max(wide, deep) * unit) / 2;
}

/** what is in this world of what a map tells one by one */
export interface OnMap { built: Built[]; patches: Patch[]; trees: Tree[]; plates: Plate[] }
export const emptyMap = (): OnMap => ({ built: [], patches: [], trees: [], plates: [] });

function put(on: OnMap, seen: Seen, { x, z, turn }: { x: number; z: number; turn: number }, wide: number, deep: number): void {
  if (seen === 'tree') on.trees.push({ x, z, r: Math.max(wide, deep) / 2 });
  else if (seen === 'floor') on.patches.push(oblongPatch('floor', x, z, wide / 2, deep / 2, turn));
  else on.built.push({ kind: seen, x, z, turn, halfX: wide / 2, halfZ: deep / 2 });
}

/** Sets a piece of the catalogue on a map, `scale` times as large as it is told there. One that is not `done` yet is its site. */
export function setPiece(on: OnMap, type: string, { scale = 1, ...at }: { x: number; z: number; turn: number; scale?: number }, done = true): void {
  const seen = seenAs(type), [wide, , deep] = (BUILDABLE_BY_ID[type]?.size ?? [0, 0, 0]).map((far) => far * scale), plate = placedPlate(type, at, wide);
  if (plate) on.plates.push(plate);
  else if (seen) put(on, done || seen === 'floor' ? seen : 'site', at, wide, deep);
}
const placed = memoFor((b: PlacedBuilding): OnMap => {
  const on = emptyMap();
  setPiece(on, b.type, standsAt(b), isBuilt(b));
  return on;
});

/** a castle that is raised piece by piece on its foundation: the player's keep, an outlaws' stronghold */
function castleSite(on: OnMap, site: SocketSite): void {
  const { size, bare } = SITE_LAYOUTS[site.layout];
  if (!bare) on.patches.push(oblongPatch('floor', site.x, site.z, size / 2, size / 2, site.rot));
  for (const { id, kind } of siteSockets(site)) {
    const part = KEEP_PART_BY_ID[site.parts[id]];
    if (!part || site.ruined?.[id]) continue;
    const { x, z, yaw } = siteSocketWorld(site, id)!, [wide, , deep] = BUILDABLE_BY_ID[part.piece].size;
    put(on, !siteStands(site, id) ? 'site' : kind === 'centre' ? 'keep' : seenAs(part.piece)!, { x, z, turn: yaw }, wide, deep);
  }
}

/** what the player and their people have built, and the castles that are raised piece by piece. (A foundation is laid out with
 *  its castle, and not once more by itself.) */
export function whatIsBuilt(on: OnMap, pieces: readonly PlacedBuilding[], sites: readonly SocketSite[]): void {
  for (const b of pieces) {
    if (b.type === 'keep' && sites.some(({ x, z }) => x === b.x && z === b.z)) continue;
    const { built, patches, trees, plates } = placed(b);
    on.built.push(...built);
    on.patches.push(...patches);
    on.trees.push(...trees);
    on.plates.push(...plates);
  }
  for (const site of sites) castleSite(on, site);
}

/** what is set out in the worlds that one looks for on a map: the castles, their walls and towers, a hall, a tent */
const THING_SEEN: Partial<Record<ThingName, Seen>> = {
  castleHill: 'floor', castleKeep: 'keep', catapultTower: 'tower', plainTower: 'tower', crossbowTower: 'tower', ornateTower: 'tower',
  lowWall: 'wall', buttressedWall: 'wall', windowedWall: 'wall', smallCorner: 'tower', bandedCorner: 'tower',
  riverBridge: 'bridge', duelBridge: 'bridge', cannon: 'engine', siegeTower: 'engine', plinth: 'floor', dais: 'floor', honourStand: 'house',
  tent: 'tent', roundTent: 'tent', ringWall: 'fence', bush: 'tree',
};

/** ...and that is on the map where it is set down */
export function whatIsSetOut(on: OnMap, settings: readonly { x: number; z: number; yaw?: number; of: Setting['of'] }[]): void {
  for (const { x, z, yaw: turn = 0, of } of settings) for (const thing of of) one(on, { x, z, turn }, thing);
}
function one(on: OnMap, at: { x: number; z: number; turn: number }, { what, x, z, yaw = 0 }: SetDown): void {
  const seen = THING_SEEN[what], [wide, , deep] = sizeOf(what);
  if (seen) put(on, seen, { ...ownToWorld(at, x, z), turn: at.turn + yaw }, wide, deep);
}
