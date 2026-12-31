// Where the game uses what the original is made of (game/data/assetCatalog.ts), read from its own data and code.
//
// The building list and what is laid of bricks are asked what they are made of. For the rest a model, a sound or an animation
// counts as used where its name stands in the code; PLACES tells what is in each file, in plain words.
import { readdirSync, readFileSync } from 'node:fs';
import { ALONE, CLIP_ASSETS, MODEL_ASSETS, SOUND_ASSETS, type AssetUses } from '@/game/data/assetCatalog';
import { BUILDABLES } from '@/game/data/buildables';
import { type Build } from '@/game/data/builds';
import { LAID } from '@/game/data/dressing';
import { modelName, originalName } from '@/lib/modelName';

const PLACES: readonly (readonly [RegExp, string])[] = [
  [/^components\/world\/(DragonOmen|DragonSiege)/, 'the green dragon over the realm'], [/world\/(Ambient)?Wildlife|places\/Bats/, 'the wild animals'],
  [/combat\/Raider(Ram|Ladder)/, 'raids: what raiders come with'], [/Merchant|encounters\/Roads/, 'the merchant and travelers on the road'],
  [/BuildingWindow/, 'what a charge of powder does'], [/world\/(GreatHall|LitWindows)|brickwork\/hall/, 'the great hall'], [/Cedric|cedrics/, "Cedric's camp and castle"],
  [/JewelDeeps|game\/deeps/, 'the Jewel Deeps'], [/gardens?\/|QueensGardens/, "the Queen's Gardens"], [/brickwork\/arena/, "the challenges' arenas"],
  [/rig\/moulds/, 'weapons, shields and helmets in the hands and on the heads of figures'],
  [/brickwork\/rooms|data\/interiors|data\/jails|interiorResidents/, 'rooms one goes into'], [/brickwork\//, 'floors, walls and hedges of whole places'],
  [/wilds\/harbor/, 'the Lantern Harbor'], [/wilds\/isle|IsleDragon/, 'the Ember Isle'], [/wilds\/moor/, 'the Barrow Moor'], [/wilds\/wood/, 'the Hollow Wood'],
  [/wilds\/field/, "the First Builders' Field"], [/wilds\/coast/, 'the Amber Coast'], [/wilds\//, 'the wild places'], [/chess\//, 'the living chessboard'],
  [/data\/worlds/, 'a world of its own'], [/data\/jailSet|JailModel/, 'the jail of the fifth challenge'], [/campaign|Campaign/, "Richard's challenges"],
  [/data\/road\.|world\/Road/, 'the roads'], [/data\/tilt|Lists/, 'the joust'], [/data\/enemies|enemyStore/, 'enemies'], [/data\/captains|game\/captains/, 'the outlaw captains'],
  [/encounters\/people|encounters\/keepers/, 'people met on the way'], [/villagerLooks/, 'the villagers'], [/data\/minifigs|crestUnlocks/, "the player's own looks"],
  [/cast\//, 'the court and the settlements'], [/data\/companion/, 'Tam, the companion'], [/data\/engines|data\/fronts/, 'siege engines at work'], [/lib\/horses/, 'the horses one rides'],
  [/data\/dressing|game\/scenery/, 'what stands about in the places'], [/data\/castles|castleGates/, 'the castles of the worlds'], [/data\/builds\./, 'the Gatehouse'],
  [/ResourceNodes|gatheringSlice/, 'what one gathers'], [/WorkshopBench|ShotPile|SiegeCamp|BattleDome|DungeonScene/, 'the homestead and its surroundings'],
  [/places\//, 'the places of the realm'], [/seats/, 'the jewels in weapons'], [/door\//, 'the title screen'],
];
/** what names models without using them: tables about the models themselves, saved games, and the picture of them on the map */
const TABLES = /\.test\.|^testing\/|assetCatalog|assetUses|audioCatalog|saveSchema|modelName|atlas\/|labCapabilities|cloth\.ts|movingParts|data\/(laying|validate|trade|keep|types)\.|Builds\.ts$/;

const plain = (name: string): string => name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();

function code(): (readonly [string, string])[] {
  return (readdirSync('src', { recursive: true, encoding: 'utf8' }) as string[]).map((file) => file.replaceAll('\\', '/'))
    .filter((file) => /\.tsx?$/.test(file) && !TABLES.test(file)).sort()
    .map((file) => [file, readFileSync(`src/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')] as const);
}

export function usesNow(): AssetUses {
  const uses = new Map<string, Set<string>>(), files = code();
  const use = (model: string, where: string): void => {
    const id = originalName(modelName(model).split('#')[0]);
    if (MODEL_ASSETS[id]) uses.set(id, (uses.get(id) ?? new Set()).add(where));
  };
  const made = (build: Build | undefined, where: string): void => build?.of.forEach(({ what }) => use(what, where));
  for (const { id, name, made: build, model } of BUILDABLES) {
    const where = id.startsWith('gen_') ? ALONE : name;
    made(build, where);
    if (!build && model) use(model, where);
  }
  for (const [name, build] of Object.entries(LAID)) made(build(), plain(name));

  const named = (name: string): RegExp => new RegExp(`['"\`/]${name.replace(/[-.]/g, '\\$&')}(\\.glb)?(#\\w+)?['"\`]`);
  for (const id of Object.keys(MODEL_ASSETS)) {
    const as = named(id);
    for (const [file, text] of files) if (as.test(text)) {
      const place = PLACES.find(([where]) => where.test(file));
      if (place) use(id, place[1]);
    }
  }
  const all = files.map(([, text]) => text).join('\n');
  // (a sound is played, or is somebody's; "crossbow" alone may be a weapon)
  const played = all.split('\n').filter((line) => /play|setLoop|[sS]ound|lines:|bark|\? \[|: \[|siegeCrew|stone:/.test(line)).join('\n');
  return {
    models: Object.fromEntries([...uses].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, where]) => [id, [...where].sort()])),
    sounds: Object.keys(SOUND_ASSETS).filter((id) => named(id).test(played)),
    anims: Object.keys(CLIP_ASSETS).filter((id) => named(id).test(all)),
  };
}
