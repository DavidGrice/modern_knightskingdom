// The catalogue: every piece the player can place, made up by hand or one of the original's bricks, and the lookups that are
// pure functions of it.
//
// How large a piece is, is not typed in. One made of a model of the original's is as large as that model (modelSizes.ts),
// drawn at one of the game's two scales (lib/scale.ts):
//
//   life(file)     what people handle and work: furniture, stores, plants, charges, siege engines, carts, loose bricks
//   castle(file)   a castle's masonry, an eighth larger than life, so that it fits the building grid: walls of 8 m, towers of 4
//
// and one that is built of several is as large as they are together (data/builds.ts). Whatever is drawn at neither scale, or
// takes more room than its model does, says so and why.
import { modelName } from '@/lib/modelName';
import { GRID_UNIT, UNIT, WORLD_SCALE } from '@/lib/scale';
import type { Buildable } from '../../types';
import GENERATED from '../bricks.generated.json';
import { GATE, GATEHOUSE, just, layOut, type Build } from '../builds';
import { CAMPFIRE, ridgeTent } from '../campBuilds';
import { HUT, INFIRMARY, LONG_TABLE, PALISADE, STABLE, STOCKPILE, STOREHOUSE, TAVERN } from '../farmBuilds';
import { BED, railOf } from '../hallBuilds';
import { AQUEDUCT, ENGINE_YARD, GREAT_CHURCH, MINE, WATERFALL } from '../cityBuilds';
import { LIGHTHOUSE, MOAT, QUAY, RIVER, RIVER_END, ROWBOAT, TOWN_BRIDGE, TRADE_SHIP } from '../harborBuilds';
import { CHAPEL, LION_GATE, RAVEN_TOWER, SCRIBES_HOUSE, WINDMILL } from '../landmarkBuilds';
import { COTTAGE, FOUNTAIN, HARBOR_HOUSE, LANTERN, PADDOCK, STAKE_GATE, STONE_COTTAGE, floorsOf, SWAN_POND, townHouse, TOWN_HOUSES, WATERMILL, WELL } from '../townBuilds';
import { fieldAt, MARKET_STALL, SMITHY } from '../workBuilds';
import { drawnAt, fileOf, pictureOf, urlOf, type ModelFile } from '../modelSizes';
import { GRID, STUD } from './region';

/** a piece that is one of the original's models: its picture, the model, and how large that is with `unit` metres to a unit
 *  of its file */
const at = (unit: number, file: ModelFile) => ({ thumb: pictureOf(file), made: just(file, unit), ...drawnAt(file, unit) });
const life = (file: ModelFile) => at(UNIT, file);
const castle = (file: ModelFile) => at(GRID_UNIT, file);
/** ...and of that a run of wall */
const wall = (file: ModelFile) => ({ ...castle(file), onItsStone: true as const });
/** the same, taking up `metres` of ground each way */
const onSquare = (metres: number, piece: ReturnType<typeof castle>) => ({ ...piece, size: [metres, piece.size[1], metres] as const });
/** a piece that is built of several of them (it has no picture) */
const built = (made: Build) => ({ made, size: layOut(made).size });

/** the original's standard pole, on which the game's torch burns */
const TORCH = just('castle_accessories/04_l395700', UNIT);

// What a homestead is made of. Size = [width, height, depth] in metres, at rotation 0.
const CRAFTED: Buildable[] = [
  {
    // (higher than its bricks, for it burns)
    id: 'campfire', name: 'Campfire', mark: 'flame', ...built(CAMPFIRE), size: [2, 0.9, 2], burns: true,
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 4 }, station: 'campfire', buildXp: 10,
  },
  {
    // (the original has no bench: this is its crate)
    id: 'workbench', name: 'Workbench', ...life('scenery/l301500'),
    category: 'essentials', snap: GRID, stackable: false,
    cost: { plank: 6 }, station: 'workbench', buildXp: 15,
    // 2 × Brick 1×4 + 1 × Brick 8×8 = 6 plank
    pieces: [{ id: 'gen_12_l301000', qty: 2 }, { id: 'gen_48_l420100', qty: 1 }],
  },
  {
    id: 'forge', name: 'Forge', mark: 'iron', ...built(SMITHY), category: 'essentials',
    snap: GRID, stackable: false,
    cost: { stone: 8, wood: 2 }, station: 'forge', buildXp: 30,
    requiresUnlock: 'mining',
  },
  {
    // (more room is left round it than its pole takes)
    id: 'torch', name: 'Torch', mark: 'sun', ...built(TORCH), size: [0.7, layOut(TORCH).size[1], 0.7], burns: true, category: 'essentials',
    snap: 1, stackable: false,
    cost: { wood: 2 }, buildXp: 4,
  },
  {
    id: 'bed', name: 'Bed', mark: 'moon', ...built(BED), sleeps: true,
    category: 'essentials', snap: 1, stackable: false,
    cost: { plank: 4, flowers: 1 }, buildXp: 12,
  },
  {
    id: 'barrel', name: 'Barrel', ...life('scenery/l248900'),
    category: 'essentials', snap: 1, stackable: true,
    cost: { plank: 2 }, buildXp: 5,
  },
  {
    // where your people sit down to their supper (game/tables.ts)
    id: 'long_table', name: 'Long Table', mark: 'bread', ...built(LONG_TABLE), goneRound: true,
    category: 'essentials', snap: 1, stackable: false,
    cost: { plank: 8, wood: 2 }, buildXp: 15,
  },
  {
    // where the village has its supper and spends the evening, out of the wind and the rain (game/tavern.ts)
    id: 'tavern', name: 'Tavern', mark: 'pot', ...built(TAVERN),
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 10, plank: 16, stone: 14 }, buildXp: 70,
    requiresUnlock: 'building2',
  },
  {
    // with one, whoever is knocked down is soon up again, and the guards' wounds heal (game/infirmary.ts)
    id: 'infirmary', name: 'Infirmary', mark: 'herb', ...built(INFIRMARY),
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 6, plank: 12, stone: 10, herb: 4 }, buildXp: 55,
    requiresUnlock: 'building2',
  },
  {
    // bread is baked of what it grinds, and there is more of it (game/mill.ts); its sails turn (components/world/Windmill.tsx)
    id: 'windmill', name: 'Windmill', mark: 'wheat', ...built(WINDMILL),
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 12, plank: 24, stone: 24 }, buildXp: 90,
    requiresUnlock: 'building2',
  },
  {
    // its bell calls the village in the evening, and people are more content for it; and one can keep watch there (game/chapel.ts)
    id: 'chapel', name: 'Chapel', mark: 'star', ...built(CHAPEL),
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 6, plank: 18, stone: 36 }, buildXp: 100,
    requiresUnlock: 'mining',
  },
  {
    // ravens bring word sooner with it, and fetch help (game/ravenTower.ts)
    id: 'raven_tower', name: "Ravens' Tower", mark: 'raven', ...built(RAVEN_TOWER),
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 6, plank: 14, stone: 32 }, buildXp: 90,
    requiresUnlock: 'mining',
  },
  {
    // where the chronicle is read, and where more of it is kept (game/chronicle.ts)
    id: 'scribes_house', name: "Scribe's House", mark: 'quill', ...built(SCRIBES_HOUSE),
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 8, plank: 16, stone: 8 }, buildXp: 55,
    requiresUnlock: 'building2',
  },
  {
    // where villagers bring what they have gathered (the middle of the homestead, as long as none is built)
    id: 'stockpile', name: 'Stockpile', mark: 'wood', ...built(STOCKPILE),
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 6 }, buildXp: 10,
  },
  {
    // It holds far more of everything than a stockpile (game/storage.ts), and all villagers of its settlement carry more at a
    // time for it (attributes.ts's externalCapacityBonus)
    id: 'storehouse', name: 'Storehouse', mark: 'sack', ...built(STOREHOUSE),
    category: 'essentials', snap: GRID, stackable: false,
    cost: { plank: 10, stone: 6 }, buildXp: 35,
    requiresUnlock: 'building2',
    // 2 × Brick 8×8 + 2 × Brick 1×4 = 10 plank, 1 × Wall Section 7×7 = 6 stone
    pieces: [{ id: 'gen_48_l420100', qty: 2 }, { id: 'gen_12_l301000', qty: 2 }, { id: 'gen_24_l607200', qty: 1 }],
  },
  {
    id: 'flowerbed', name: 'Flower Bed', ...life('scenery/l374100'),
    category: 'essentials', snap: 1, stackable: false,
    cost: { flowers: 1 }, buildXp: 4,
  },
  {
    // as large as all the trees that grow in the game
    id: 'tree', name: 'Garden Tree', ...at(WORLD_SCALE, 'scenery/l243500'),
    category: 'essentials', snap: 1, stackable: false,
    cost: { wood: 6 }, buildXp: 8,
  },
  {
    // (its panel is eight studs long: placed by the stud, the next one meets it)
    id: 'fence', name: 'Wooden Fence', ...life('scenery/l607900'),
    category: 'essentials', snap: STUD, stackable: false,
    cost: { plank: 2 }, buildXp: 5,
  },
  {
    // a low cluster of fronds, the nearest thing to a potted plant that the original has
    id: 'plant', name: 'Palm Plant', ...life('scenery/l625500'),
    category: 'essentials', snap: 1, stackable: false,
    cost: { wood: 2 }, buildXp: 5,
  },
  {
    id: 'palisade', name: 'Palisade Wall', mark: 'plank', ...built(PALISADE), crosses: true,
    category: 'walls', snap: GRID, stackable: true,
    cost: { plank: 4, stone: 1 }, buildXp: 12,
    requiresUnlock: 'building2',
    // 4 × Roof Slope 2×1 (the rails) = 4 plank, 1 × Wall Section 2×2 (the footing) = 1 stone
    pieces: [{ id: 'gen_00_l304000', qty: 4 }, { id: 'gen_10_l235700', qty: 1 }],
  },
  { id: 'stake_gate', name: 'Palisade Gateway', mark: 'gate', ...built(STAKE_GATE),
    category: 'walls', snap: GRID, stackable: false,
    cost: { plank: 6, stone: 1 }, buildXp: 16, requiresUnlock: 'building2' },
  {
    // (a wall of 8 m costs 10 stone whichever model it is)
    id: 'stonewall', name: 'Castle Wall (Crenellated)', ...wall('buildings/mc007'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 10 }, buildXp: 20,
    requiresUnlock: 'mining',
    // 2 × Wall Section 2×5 + 2 × Wall Section 2×2 = 10 stone
    pieces: [{ id: 'gen_14_l444400', qty: 2 }, { id: 'gen_10_l235700', qty: 2 }],
  },
  {
    id: 'tower', name: 'Watch Tower', ...castle('buildings/mc003'),
    category: 'defense', snap: GRID, stackable: true,
    cost: { stone: 10, plank: 2 }, buildXp: 35,
    requiresUnlock: 'smithing',
    // 2 × Wall Section 2×5 + 2 × Tower Piece 2×2 = 10 stone, 2 × Roof Slope 2×1 = 2 plank
    pieces: [{ id: 'gen_14_l444400', qty: 2 }, { id: 'gen_06_l394100', qty: 2 }, { id: 'gen_00_l304000', qty: 2 }],
  },
  {
    // an arch in a wall, with a portcullis in it that goes up and down (MovingPieces.tsx)
    id: 'gate', name: 'Castle Gate', mark: 'gate', ...built(GATE),
    category: 'defense', snap: GRID, stackable: true,
    cost: { stone: 4, iron_bar: 1 }, buildXp: 25,
    requiresUnlock: 'smithing',
  },
  {
    // The same between two towers of its own, each with a post for a guard (data/stations.ts). It takes a ram a good while to break it
    // open (siege.ts), where any other gate bursts at the first blow
    id: 'lion_gate', name: 'Lion Gate', mark: 'gate', ...built(LION_GATE),
    category: 'defense', snap: GRID, stackable: false,
    cost: { stone: 60, plank: 12, iron_bar: 5 }, buildXp: 130,
    requiresUnlock: 'keep',
  },
  {
    // the same between two towers, as wide as a run of a castle's walls: what the Gatehouse of the Grand Keep and of an
    // outlaws' stronghold is (data/keep.ts), and nobody's to place
    id: 'gatehouse', name: 'Gatehouse', mark: 'keep', ...built(GATEHOUSE),
    category: 'defense', snap: GRID, stackable: false,
    cost: {}, buildXp: 0, fixture: true,
  },
  {
    // A way into one's own yard: a door of bars that swings on its hinges (MovingPieces.tsx). Shut it stops whoever comes and
    // closes a run of walls, open it lets the player and their villagers through, by the same rules and in the same record as a
    // gate (types/world.ts's isDoorLike). It is cheaper than the gate, and to be had earlier.
    //
    // It is 2 m wide rather than 2.1, as life would have it: a square of the building grid, the gap it is to close.
    id: 'door', name: 'Barred Door', ...at(2 / 48, 'windows_doors/12_l407100'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { plank: 5, iron_bar: 1 }, buildXp: 18,
    requiresUnlock: 'building2',
  },
  {
    // Opened and shut as a door is, and shut it keeps shots out as a wall does. It is too low to count as a wall of a fort
    // (walls.ts's RAMPART_MIN_HEIGHT), and that is meant: a window neither closes a ring nor breaks one.
    id: 'window', name: 'Window', ...life('windows_doors/14_l453201'),
    category: 'walls', snap: 1, stackable: true,
    cost: { plank: 3 }, buildXp: 10,
    requiresUnlock: 'building2',
    // 3 × the brick it is (1 plank each)
    pieces: [{ id: 'gen_14_l453201', qty: 3 }],
  },
  {
    // The FOUNDATION, not the castle: a courtyard of 16 m with nine places in it, whose corners, walls and bailey are chosen
    // and raised one at a time (data/keep.ts), each paid for as it is raised.
    id: 'keep', name: 'Castle Foundation', thumb: pictureOf('buildings/mc001'), model: urlOf('buildings/mc001'),
    category: 'defense', size: [16, 0.3, 16], snap: GRID, stackable: false,
    cost: { stone: 12, plank: 6 }, buildXp: 60,
    requiresUnlock: 'keep',
    // 2 × Wall Section 7×7 = 12 stone, 2 × Roof Slope 8×6 = 6 plank
    pieces: [{ id: 'gen_24_l607200', qty: 2 }, { id: 'gen_54_l451500', qty: 2 }],
  },
  {
    // (as it is before anything is sown)
    id: 'farmplot', name: 'Farm Plot', mark: 'wheat', ...built(fieldAt(0)), category: 'essentials',
    snap: 1, stackable: false,
    cost: { wood: 2, stone: 1 }, buildXp: 8,
  },
  {
    // The original's (oc6095-2). Its beam sweeps round over people's heads, 7 m across: what stands on the ground is its base,
    // four studs by six
    id: 'quintain', name: 'Quintain', mark: 'spear', made: just('buildings/oc6095-2', UNIT), category: 'defense',
    size: [4 * STUD, life('buildings/oc6095-2').size[1], 6 * STUD], snap: 1, stackable: false,
    cost: { plank: 3, stone: 1 }, buildXp: 10,
    requiresUnlock: 'building2',
    // 1 × Roof Slope 8×6 (the crossarm) = 3 plank, 1 × Tower Piece 1×1 (the footing of its post) = 1 stone
    pieces: [{ id: 'gen_54_l451500', qty: 1 }, { id: 'gen_00_l306200', qty: 1 }],
  },
  {
    id: 'cannon', name: 'Cannon', ...life('cannon'), thumb: pictureOf('lab/c3_cannon'),
    category: 'defense', snap: GRID, stackable: false,
    cost: { stone: 6, iron_bar: 2 }, buildXp: 30,
    requiresUnlock: 'smithing',
  },
  {
    id: 'warcart', name: 'Battering Cart', mark: 'cart', ...life('oc4806'), thumb: undefined,
    category: 'defense', snap: GRID, stackable: false,
    cost: { plank: 6, iron_bar: 1 }, buildXp: 25,
    requiresUnlock: 'smithing',
    pushable: { name: 'the Battering Ram', rams: true },
  },
  {
    id: 'bladecart', name: 'Blade Cart', mark: 'cog', ...life('oc4807'), thumb: undefined,
    category: 'defense', snap: GRID, stackable: false,
    cost: { plank: 5, iron_bar: 1 }, buildXp: 25,
    requiresUnlock: 'smithing',
    hitches: true,
  },
  {
    id: 'market_stall', name: 'Market Stall', mark: 'coin', ...built(MARKET_STALL), category: 'essentials',
    snap: GRID, stackable: false,
    cost: { plank: 8, stone: 4 }, buildXp: 30,
    requiresUnlock: 'smithing',
    // 2 × Brick 8×8 (the counter and the awning) = 8 plank, 4 × Tower Piece 2×2 (the posts) = 4 stone
    pieces: [{ id: 'gen_48_l420100', qty: 2 }, { id: 'gen_06_l394100', qty: 4 }],
  },
];

/** The original's bricks and set pieces, as scripts/prepare-assets.mjs lists them, each one for its own sake: life size, and
 *  placed by the stud. (The list has a size for each of them as well. That is not read here: some were taken while parts of
 *  the model still lay the wrong way round.) */
interface GeneratedPiece {
  id: string; name: string; cat: string; model: string;
  cost: Record<string, number>;
}

const GENERATED_BUILDABLES: Buildable[] = (GENERATED as unknown as GeneratedPiece[]).map((g) => ({
  id: g.id,
  name: g.name,
  ...life(fileOf(g.model)),
  category: g.cat as Buildable['category'],
  snap: STUD,
  stackable: true,
  cost: g.cost as Buildable['cost'],
  buildXp: 3,
  requiresUnlock: g.cat === 'castle' || g.cat === 'walls' ? 'mining' : 'building2',
}));

/** The list has the large pieces of the original's sets as well, and most of these are pieces with a name, a price and a use of
 *  their own, which are earned in the workshop (components/hud/build/offers.ts). They are not to be had a second time for a
 *  few stones. */
function retire(generated: Buildable[], named: readonly Buildable[]): Buildable[] {
  const ofSets = new Set(named.flatMap(({ made }) => (made?.of.length === 1 ? [made.of[0].what] : [])).filter((file) => file.startsWith('buildings/')));
  return generated.map((b) => (ofSets.has(b.made!.of[0].what) ? { ...b, retired: true } : b));
}

// Walls, towers and the larger set pieces. What a wall is to the game (straight, corner or tower, breached or ruined) is in
// the rig lab's data (data/labCapabilities.ts), as is what stands on what.
const PREFABS: Buildable[] = [
  // somewhere to keep a captured horse: it stands in a stall (game/stalls.ts)
  { id: 'stable', name: 'Stable', mark: 'horse', ...built(STABLE), seals: true,
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 14, plank: 8 }, buildXp: 45 },
  // a home for one of your people (game/beds.ts), as those that stand in the village are (data/world.ts)
  { id: 'hut', name: 'Hut', mark: 'keep', ...built(HUT), sleeps: true,
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 4, plank: 6, stone: 4 }, buildXp: 30 },
  // ...and larger ones, with a chimney
  { id: 'cottage', name: 'Cottage', mark: 'keep', ...built(COTTAGE), sleeps: true,
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 6, plank: 12, stone: 10 }, buildXp: 45, requiresUnlock: 'building2' },
  { id: 'stone_cottage', name: 'Stone Cottage', mark: 'keep', ...built(STONE_COTTAGE), sleeps: true,
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 4, plank: 8, stone: 18 }, buildXp: 50, requiresUnlock: 'mining' },
  // the houses of a town, one like the other but for their colors
  ...Object.entries(TOWN_HOUSES).map(([color, house]): Buildable => ({
    id: townHouse(color), name: `${color} Town House`, mark: 'keep', ...built(house), sleeps: true,
    category: 'essentials', snap: GRID, stackable: false,
    cost: floorsOf(color) > 2 ? { wood: 8, plank: 32, stone: 20 } : { wood: 6, plank: 22, stone: 14 }, buildXp: 30 * floorsOf(color), requiresUnlock: 'mining' })),
  { id: 'harbor_house', name: 'Harbor House', mark: 'keep', ...built(HARBOR_HOUSE), sleeps: true,
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 10, plank: 24, stone: 12 }, buildXp: 60, requiresUnlock: 'mining' },
  { id: 'watermill', name: 'Water Mill', mark: 'waves', ...built(WATERMILL), afloat: true,
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 16, plank: 24, stone: 14 }, buildXp: 70, requiresUnlock: 'mining' },
  { id: 'lighthouse', name: 'River Lighthouse', mark: 'sun', ...built(LIGHTHOUSE),
    category: 'decor', snap: GRID, stackable: false,
    cost: { stone: 40, plank: 6, iron_bar: 2 }, buildXp: 80, requiresUnlock: 'mining' },
  // what a city has (data/cityBuilds.ts)
  { id: 'great_church', name: 'Great Church', mark: 'star', ...built(GREAT_CHURCH),
    category: 'essentials', snap: GRID, stackable: false,
    cost: { stone: 120, plank: 40, iron_bar: 6, gold: 60 }, buildXp: 200, requiresUnlock: 'mining' },
  { id: 'aqueduct', name: 'Aqueduct', mark: 'waves', ...built(AQUEDUCT),
    category: 'decor', snap: GRID, stackable: false,
    cost: { stone: 36 }, buildXp: 50, requiresUnlock: 'mining' },
  { id: 'waterfall', name: 'Aqueduct Waterfall', mark: 'waves', ...built(WATERFALL), goneRound: true,
    category: 'decor', snap: GRID, stackable: false,
    cost: { stone: 26, flowers: 2 }, buildXp: 50, requiresUnlock: 'mining' },
  { id: 'mine', name: 'Mine', mark: 'hammer', ...built(MINE),
    category: 'decor', snap: GRID, stackable: false,
    cost: { stone: 30, wood: 6, iron_bar: 2 }, buildXp: 50, requiresUnlock: 'mining' },
  { id: 'engine_yard', name: "Engine Builder's Yard", mark: 'hammer', ...built(ENGINE_YARD),
    category: 'decor', snap: GRID, stackable: false,
    cost: { wood: 14, plank: 16, stone: 6 }, buildXp: 45, requiresUnlock: 'building2' },
  // one lies in it on the ground, as in the open but out of the rain
  { id: 'tent', name: 'Tent', mark: 'moon', ...built(ridgeTent()), sleeps: true,
    category: 'essentials', snap: GRID, stackable: false,
    cost: { wood: 4, flowers: 1 }, buildXp: 10 },
  { id: 'well', name: 'Well', mark: 'pail', ...built(WELL),
    category: 'decor', snap: GRID, stackable: false,
    cost: { wood: 3, stone: 8 }, buildXp: 20 },
  // (the villagers go round the water, which one can wade through)
  { id: 'swan_pond', name: 'Swan Pond', mark: 'waves', ...built(SWAN_POND), goneRound: true,
    category: 'decor', snap: GRID, stackable: false,
    cost: { stone: 12, flowers: 2 }, buildXp: 25 },
  { id: 'town_fountain', name: 'Town Fountain', mark: 'waves', ...built(FOUNTAIN), goneRound: true,
    category: 'decor', snap: GRID, stackable: false,
    cost: { stone: 30, gold: 20 }, buildXp: 50, requiresUnlock: 'mining' },
  { id: 'lantern', name: 'Lantern', mark: 'sun', ...built(LANTERN),
    category: 'essentials', snap: 1, stackable: false,
    cost: { stone: 2, iron_bar: 1 }, buildXp: 10, requiresUnlock: 'smithing' },
  // a river is laid by lengths, and what floats on it stands over those
  { id: 'river', name: 'River', mark: 'waves', ...built(RIVER), flows: true, goneRound: true,
    category: 'decor', snap: GRID, stackable: false,
    cost: { stone: 20 }, buildXp: 30, requiresUnlock: 'mining' },
  { id: 'river_end', name: 'River End', mark: 'waves', ...built(RIVER_END), flows: true, goneRound: true,
    category: 'decor', snap: GRID, stackable: false,
    cost: { stone: 14 }, buildXp: 20, requiresUnlock: 'mining' },
  { id: 'moat', name: 'Moat', mark: 'waves', ...built(MOAT), flows: true, goneRound: true,
    category: 'decor', snap: GRID, stackable: false,
    cost: { stone: 14 }, buildXp: 22, requiresUnlock: 'mining' },
  { id: 'town_bridge', name: 'Bridge with Torches', mark: 'waves', ...built(TOWN_BRIDGE), afloat: true,
    category: 'decor', snap: GRID, stackable: false,
    cost: { plank: 12, iron_bar: 1 }, buildXp: 30, requiresUnlock: 'mining' },
  { id: 'quay', name: 'Quay', mark: 'waves', ...built(QUAY), goneRound: true,
    category: 'decor', snap: GRID, stackable: false,
    cost: { stone: 16, plank: 4, iron_bar: 1 }, buildXp: 30, requiresUnlock: 'mining' },
  { id: 'trade_ship', name: 'Trading Ship', mark: 'waves', ...built(TRADE_SHIP), afloat: true, goneRound: true,
    category: 'decor', snap: GRID, stackable: false,
    cost: { wood: 20, plank: 60, flowers: 4 }, buildXp: 90, requiresUnlock: 'mining' },
  { id: 'rowboat', name: 'Rowboat', mark: 'waves', ...built(ROWBOAT), afloat: true, goneRound: true,
    category: 'decor', snap: GRID, stackable: false,
    cost: { wood: 2, plank: 8 }, buildXp: 15 },
  { id: 'paddock', name: 'Paddock', mark: 'horse', ...built(PADDOCK), goneRound: true,
    category: 'decor', snap: GRID, stackable: false,
    cost: { wood: 4, plank: 14 }, buildXp: 25 },
  { id: 'mc005', name: 'Castle Wall (Low)', ...wall('buildings/mc005'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 7 }, buildXp: 28, requiresUnlock: 'mining' },
  { id: 'mc006', name: 'Castle Wall (Plain)', ...wall('buildings/mc006'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 10 }, buildXp: 40, requiresUnlock: 'mining' },
  { id: 'mc004', name: 'Wall Corner', ...castle('buildings/mc004'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 8 }, buildXp: 30, requiresUnlock: 'mining' },
  // The two small corners are 3.2 m square, and take up 4: two squares of the grid, so that they stand in the middle of
  // them, in line with the walls of 8 m
  { id: 'mc001', name: 'Wall Corner (Small)', ...onSquare(4, castle('buildings/mc001')),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 6 }, buildXp: 26, requiresUnlock: 'mining' },
  { id: 'mc002', name: 'Wall Corner (Banded)', ...onSquare(4, castle('buildings/mc002')),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 6 }, buildXp: 26, requiresUnlock: 'mining' },
  { id: 'mc008', name: 'Castle Wall (Windowed)', ...wall('buildings/mc008'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 10 }, buildXp: 40, requiresUnlock: 'mining' },
  // the Watch Tower's model and price, for a run of walls: nobody can be posted on this one
  { id: 'mc003', name: 'Wall Turret', ...castle('buildings/mc003'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 10, plank: 2 }, buildXp: 35, requiresUnlock: 'mining' },
  // The wall of Richard's Challenge II, raised where it is marked on that ground. It is Castle Wall (Plain) over again, and
  // needs no unlock, so that a new player can take the challenge: hence it is that ground's alone (`onlyAt`)
  { id: 'c2_wall', name: 'Challenge Wall', ...wall('lab/c2_wall'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 8 }, buildXp: 32, onlyAt: 'challenge-2' },
  { id: 'mc009', name: 'Breached Wall', ...wall('buildings/mc009'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 7 }, buildXp: 25, requiresUnlock: 'mining' },
  { id: 'mc010', name: 'Ruined Wall', ...wall('buildings/mc010'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 5 }, buildXp: 15, requiresUnlock: 'mining' },
  // The four corner towers of one castle of the original's (`castleSet: 'oc6098'` in the lab's data), which stand on its
  // base plate, the Drawbridge Front below, round the Castle Centerpiece. Two are siege engines as well (data/engines.ts).
  { id: 'oc6098-3', name: 'Corner Tower (Catapult)', ...castle('buildings/oc6098-3'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { wood: 10, plank: 6, stone: 4, iron_bar: 2 }, buildXp: 45, requiresUnlock: 'smithing' },
  { id: 'oc6098-4', name: 'Corner Tower (Plain)', ...castle('buildings/oc6098-4'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 8 }, buildXp: 30, requiresUnlock: 'mining' },
  { id: 'oc6098-5', name: 'Corner Tower (Crossbow)', ...castle('buildings/oc6098-5'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { wood: 8, plank: 5, stone: 4, iron_bar: 2 }, buildXp: 42, requiresUnlock: 'smithing' },
  { id: 'oc6098-6', name: 'Corner Tower (Ornate)', ...castle('buildings/oc6098-6'),
    category: 'walls', snap: GRID, stackable: true,
    cost: { stone: 8, plank: 2 }, buildXp: 32, requiresUnlock: 'mining' },
  // two spears, an axe, a sword and a shield, leant against a rail
  { id: 'weapons_rack', name: 'Weapons Rack', mark: 'swords', ...built(railOf(5)),
    category: 'prefab', size: [layOut(railOf(5)).size[0], 2.5, 0.6], hung: true, snap: 1, stackable: false,
    cost: { wood: 3, iron_bar: 1 }, buildXp: 15 },
  // a guard tower, with weapons of its own at its foot
  { id: 'oc6094-1', name: 'Weapons Tower', ...castle('buildings/oc6094-1'),
    category: 'prefab', snap: GRID, stackable: false,
    cost: { stone: 10, iron_bar: 2 }, buildXp: 35, requiresUnlock: 'smithing' },
  { id: 'oc6094-2', name: 'Jail Cell', ...castle('buildings/oc6094-2'),
    category: 'prefab', snap: GRID, stackable: false,
    cost: { stone: 12, iron_bar: 2 }, buildXp: 40, requiresUnlock: 'smithing', jail: 2 },
  { id: 'oc6094b5', name: 'Jail Tower', ...castle('buildings/oc6094b5'),
    category: 'prefab', snap: GRID, stackable: false,
    cost: { stone: 20, wood: 6, iron_bar: 3 }, buildXp: 70, requiresUnlock: 'smithing', jail: 4 },
  { id: 'oc6098b3', name: 'Jewel Tower', ...castle('buildings/oc6098b3'),
    category: 'prefab', snap: GRID, stackable: false,
    cost: { stone: 18, iron_bar: 2, gold: 40 }, buildXp: 65, requiresUnlock: 'keep' },
  // the front of a whole castle with its own drawbridge, and an undertaking to match
  { id: 'oc6098-1', name: 'Drawbridge Front', ...castle('buildings/oc6098-1'),
    category: 'prefab', snap: GRID, stackable: false,
    cost: { stone: 40, plank: 16, iron_bar: 6 }, buildXp: 120, requiresUnlock: 'keep' },
  { id: 'oc6032b4', name: 'Armory Stand', ...life('buildings/oc6032b4'),
    category: 'prefab', snap: GRID, stackable: false,
    cost: { wood: 4, iron_bar: 2 }, buildXp: 18 },
  { id: 'oc6095-1', name: 'Skeleton Display', ...castle('buildings/oc6095-1'),
    category: 'prefab', snap: GRID, stackable: false,
    cost: { stone: 6, wood: 2 }, buildXp: 25, requiresUnlock: 'building2' },
  { id: 'oc6096b5', name: 'Springboard', ...castle('buildings/oc6096b5'), afloat: true,
    category: 'prefab', snap: GRID, stackable: false,
    cost: { wood: 10, plank: 4 }, buildXp: 35, requiresUnlock: 'building2' },
  // the tallest of the original's arches, with a portcullis in it: a castle's gatehouse...
  { id: 'gatehouse_arch', name: 'Gatehouse Arch', ...castle('arches/16_l302721'),
    category: 'prefab', snap: GRID, stackable: false,
    cost: { stone: 18, iron_bar: 2 }, buildXp: 55, requiresUnlock: 'keep' },
  // ...and the next, an arch and nothing more, for a garden
  { id: 'garden_arch', name: 'Garden Arch', ...life('arches/14_l302720'),
    category: 'decor', snap: GRID, stackable: false,
    cost: { stone: 6 }, buildXp: 15 },
  // The cloth of a tent, 5.6 m wide if it were life size: hung as a banner it is 2.4 m, to be put on a wall
  { id: 'banner', name: 'War Banner', ...at(2.4 / 128, 'castle_accessories/18_l7196300'),
    category: 'decor', snap: 1, stackable: false,
    cost: { wood: 2, flowers: 1 }, buildXp: 8 },
];

// Siege engines, charges and carts. Which piece is an engine, where its front is, what of it moves and what it throws is not
// said here: that is read from the original's own files (data/engines.ts). Four are charges that harm walls and carts, as the
// rig lab has them (`traits.explosive`).
const SIEGE: Buildable[] = [
  { id: 'oc6096-4', name: 'Catapult', ...life('lab/oc6096-4'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { wood: 12, plank: 8, iron_bar: 2 }, buildXp: 55, requiresUnlock: 'smithing' },
  { id: 'oc6096-3', name: 'Stone Thrower', ...life('lab/oc6096-3'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { wood: 16, plank: 10, iron_bar: 3 }, buildXp: 70, requiresUnlock: 'smithing' },
  { id: 'oc1289', name: 'Stone Thrower (Small)', ...life('lab/oc1289'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { wood: 8, plank: 4, iron_bar: 1 }, buildXp: 35, requiresUnlock: 'smithing' },
  { id: 'oc4806b2', name: 'Crossbow Station', ...life('lab/oc4806b2'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { wood: 10, plank: 6, iron_bar: 2 }, buildXp: 45, requiresUnlock: 'smithing' },
  { id: 'oc4806b3', name: 'Crossbow Turret', ...life('lab/oc4806b3'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { wood: 8, plank: 5, iron_bar: 2 }, buildXp: 40, requiresUnlock: 'smithing' },
  { id: 'oc4801', name: 'Turntable Turret', ...life('lab/oc4801'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { wood: 6, plank: 4, iron_bar: 1 }, buildXp: 32, requiresUnlock: 'smithing' },
  { id: 'oc6032b2', name: 'Defense Catapult', ...life('lab/oc6032b2'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { wood: 12, plank: 6, iron_bar: 2 }, buildXp: 50, requiresUnlock: 'smithing' },
  { id: 'oc6096b4', name: 'Wall Cannon', ...life('lab/oc6096b4'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { stone: 8, iron_bar: 3 }, buildXp: 48, requiresUnlock: 'smithing' },
  { id: 'oc6096b3', name: 'Siege Tower', ...life('lab/oc6096b3'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { wood: 30, plank: 20, iron_bar: 6 }, buildXp: 110, requiresUnlock: 'keep' },
  // The way UP a wall that cannot be knocked down: a stub of masonry with a wooden ladder in it, the one piece the lab has as
  // a ladder. It is masonry, and as large as a castle's, 3.1 m: with a pull-up that is enough for the walk of any castle wall
  // (3.84 m). For what is higher, the top of a gate say, one can be put on the other, as no other piece here can: the climb
  // goes by the top of the whole stack (interaction/climb.ts's climbTargetFor).
  { id: 'oc6096-5', name: 'Siege Stair', ...castle('buildings/oc6096-5'),
    category: 'siege', snap: 1, stackable: true,
    cost: { stone: 3, wood: 8, plank: 4 }, buildXp: 20, requiresUnlock: 'building2' },
  // charges: set one down, strike it, and it takes what is around it along (traits.explosive.damagesWalls)
  { id: 'l248901', name: 'Powder Barrel', ...life('lab/l248901'),
    category: 'siege', snap: 1, stackable: false,
    cost: { wood: 4, stone: 2 }, buildXp: 18, requiresUnlock: 'smithing' },
  { id: 'l473801', name: 'Powder Chest', ...life('lab/l473801'),
    category: 'siege', snap: 1, stackable: false,
    cost: { wood: 6, stone: 3 }, buildXp: 22, requiresUnlock: 'smithing' },
  { id: 'l394101', name: 'Powder Charge', ...life('lab/l394101'),
    category: 'siege', snap: 1, stackable: false,
    cost: { wood: 2, stone: 2 }, buildXp: 12, requiresUnlock: 'smithing' },
  { id: 'l4105278', name: 'Powder Mine', ...life('lab/l4105278'),
    category: 'siege', snap: 1, stackable: false,
    cost: { wood: 1, stone: 1 }, buildXp: 8, requiresUnlock: 'smithing' },
  { id: 'signal_cannon', name: 'Signal Cannon', ...life('castle_accessories/12_l3207401'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { stone: 4, iron_bar: 1 }, buildXp: 24, requiresUnlock: 'smithing' },
  // (its second arm, with a basket, could throw a chest, the lab's `hasChestLauncher`: that is not built)
  { id: 'oc6098b1', name: 'Catapult Turret', ...life('buildings/oc6098b1'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { wood: 14, plank: 8, iron_bar: 2 }, buildXp: 58, requiresUnlock: 'smithing' },
  // the middle of the castle whose corners are the four towers above
  { id: 'oc6098b2', name: 'Castle Centerpiece', ...castle('buildings/oc6098b2'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { stone: 14, plank: 8, iron_bar: 3 }, buildXp: 70, requiresUnlock: 'smithing' },
  // two crossbows beside a throne, which its crew sits on
  { id: 'oc6032b1', name: 'Throne Turret', ...life('buildings/oc6032b1'),
    category: 'siege', snap: GRID, stackable: false,
    cost: { stone: 6, wood: 6, iron_bar: 2 }, buildXp: 38, requiresUnlock: 'smithing' },
  // Two carts, in Defense with the Battering Cart and the Blade Cart. This one has a battering head and is pushed
  { id: 'oc6096-1', name: 'Siege Ram Tower', ...life('lab/oc6096-1'),
    category: 'defense', snap: GRID, stackable: false,
    cost: { wood: 26, plank: 16, iron_bar: 5 }, buildXp: 95, requiresUnlock: 'keep',
    pushable: { name: 'the Battering Ram', rams: true, atCorner: true } },
  // The cannon of Richard's Challenge III, which the player builds and pushes up onto the platform there: the Cannon's model,
  // as large. E pushes it, so it is never fired, and it is no ram. It needs no unlock, so that a new player can take the
  // challenge, and hence it is that ground's alone (`onlyAt`): at home it would be a Cannon for less, that pushes as well.
  { id: 'c3_cannon', name: 'Field Cannon', ...life('lab/c3_cannon'),
    category: 'defense', snap: GRID, stackable: false,
    cost: { stone: 6, plank: 2 }, buildXp: 30, onlyAt: 'challenge-3',
    pushable: { name: 'the Cannon' } },
  // a catapult on wheels, with crossbows: no ram, so it is drawn (that it might loose while it stands is not built)
  { id: 'oc6032b3', name: 'Mobile Mangonel', ...life('lab/oc6032b3'),
    category: 'defense', snap: GRID, stackable: false,
    cost: { wood: 14, plank: 8, iron_bar: 3 }, buildXp: 55, requiresUnlock: 'smithing',
    hitches: true },
  // The two engines Richard's Challenge IV stands on its ground (CampaignScript.engines) for the player to man: his cannon,
  // and what the original calls a mobile trebuchet. Both are `fixture`s, so nobody builds them: they cost nothing, and taken
  // down give nothing back.
  { id: 'c4_cannon', name: "Richard's Cannon", ...life('lab/c3_cannon'),
    category: 'siege', snap: GRID, stackable: false,
    cost: {}, buildXp: 0, onlyAt: 'challenge-4', fixture: true },
  { id: 'c4_catapult', name: 'Mobile Trebuchet', ...life('lab/oc6032'),
    category: 'siege', snap: GRID, stackable: false,
    cost: {}, buildXp: 0, onlyAt: 'challenge-4', fixture: true },
  // What Richard's Challenge V stands on its ground: his workbench (the homestead's, but nothing is made at it), and the jail
  // the player builds by it brick by brick: data/jailSet.ts's set, 10 × 10.8 × 6 studs at a castle's scale (JailModel.tsx)
  { id: 'c5_bench', name: "Richard's Workbench", ...life('scenery/l301500'),
    category: 'essentials', snap: GRID, stackable: false,
    cost: {}, buildXp: 0, onlyAt: 'challenge-5', fixture: true },
  { id: 'c5_jail', name: "Richard's Jail", mark: 'lock',
    category: 'prefab', size: [4, 4.32, 2.4], snap: GRID, stackable: false,
    cost: {}, buildXp: 0, onlyAt: 'challenge-5', fixture: true, jail: 1 },
  // And his workbench in Challenge VI, where the jail is painted (findTarget.ts's workTarget); and the same jail for the
  // player to place, in the colours they gave it, which the challenge unlocks ("Now we have a model jail to use whenever we
  // want it!": data/campaign.ts's JAIL_UNLOCK). It is built anywhere at the Jail Cell's price, and for nothing where the
  // challenge marks it (campaign.ts's campaignGift). It is not tied to owning the set (setOwning), which is the player's as
  // soon as Challenge V is done, before the jail is painted.
  { id: 'c6_bench', name: "Richard's Workbench", ...life('scenery/l301500'),
    category: 'essentials', snap: GRID, stackable: false,
    cost: {}, buildXp: 0, onlyAt: 'challenge-6', fixture: true },
  { id: 'c6_jail', name: "Richard's Jail", mark: 'lock',
    category: 'prefab', size: [4, 4.32, 2.4], snap: GRID, stackable: false,
    cost: { stone: 12, iron_bar: 2 }, buildXp: 40, requiresUnlock: 'richards_jail', jail: 3 },
];

export const BUILDABLES: Buildable[] = [...CRAFTED, ...PREFABS, ...SIEGE, ...retire(GENERATED_BUILDABLES, [...CRAFTED, ...PREFABS, ...SIEGE])];

export const BUILDABLE_BY_ID: Record<string, Buildable> = Object.fromEntries(
  BUILDABLES.map((b) => [b.id, b]),
);

/** G-12b · whether a piece may be placed where the player is (`destination`, null at home), and so offered in the Build
 *  Bar: any piece anywhere, but a challenge ground's own (`onlyAt`) on that ground alone — and a challenge's fixture
 *  (G-13), which the challenge stands itself, nowhere */
export function buildableHere(b: Buildable, destination: string | null): boolean {
  return !b.fixture && (!b.onlyAt || b.onlyAt === destination);
}

/** whether it is one of the things that Richard's challenges stand on their grounds: those are his. Nothing harms them, and
 *  the player neither moves them nor takes them down. */
export const isRichards = (type: string): boolean => {
  const b = BUILDABLE_BY_ID[type];
  return !!b?.fixture && !!b.onlyAt;
};

/** G-15b · the castle's foundation set down, or moved, anywhere but home (`destination` not null): refused. Its pieces
 *  are the home keep's site (sites/sites.ts), which stands at home whatever world its foundation is put in — laid or
 *  carried to a destination, it left a foundation there (and the interaction on it) while its pieces drew, took blows
 *  and sealed the fort at home (ROADMAP.md, "a keep foundation set down at a destination leaves its pieces at home"). */
export const keepAway = (type: string, destination: string | null): boolean => type === 'keep' && destination !== null;
/** what the player is told of it: on the Build Bar's tile there, and if a foundation is set down there all the same */
export const KEEP_HOME_ONLY = 'A castle foundation can only be laid at your homestead.';

/** G-14a · whether a placed piece is a jail, where a prisoner can be taken (G-18a): the Jail Cell, the Jail Tower and
 *  Richard's Jail, the challenge's and the player's own */
export function isJail(type: string): boolean {
  return !!BUILDABLE_BY_ID[type]?.jail;
}

/**
 * Buildable id -> the rig lab's ASSET id, which are not the same thing: the
 * Castle Wall's buildable id is `stonewall` while the lab knows that mesh as
 * `mc007`, the Watch Tower is `tower` vs `mc003`, and so on. Derived from the
 * model filename so it stays right automatically as pieces are added, rather
 * than being a second table to keep in sync. Pieces with no model (procedural
 * campfire, torch…) just answer with their own id and find no lab entry,
 * which is correct — the lab never charted them.
 */
export function labAssetId(type: string): string {
  return LAB_ASSET_ID.get(type) ?? type;
}

// worked out once: what stands on a piece, climbs it, fires it or batters it asks for every placed piece, every frame
const LAB_ASSET_ID: ReadonlyMap<string, string> = new Map(
  BUILDABLES.map((b) => [b.id, b.model ? modelName(b.model) : b.id]),
);
/** the first buildable of each lab asset (the list reversed, so that the first is the one that stays) */
const BUILDABLE_OF_LAB_ASSET: ReadonlyMap<string, string> = new Map(
  BUILDABLES.filter((b) => b.model).map((b): [string, string] => [labAssetId(b.id), b.id]).reverse(),
);

/** the reverse: which buildable renders a given lab asset (used to turn a
 *  destruction-phase answer back into something placeable) */
export function buildableForLabAsset(labId: string): string | null {
  if (BUILDABLE_BY_ID[labId]) return labId;
  return BUILDABLE_OF_LAB_ASSET.get(labId) ?? null;
}

/** structural HP, derived from a piece's own resource cost — pricier
 *  structures (the keep, stone walls) shrug off far more than a cheap
 *  torch or a single brick before siege damage reduces them to rubble. */
export function maxHpFor(type: string): number {
  const b = BUILDABLE_BY_ID[type];
  if (!b) return 20;
  const totalCost = Object.values(b.cost).reduce((s: number, n) => s + (n ?? 0), 0);
  return Math.max(15, Math.round(totalCost * 3));
}
