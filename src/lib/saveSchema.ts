// CLN-09 · what makes a save loadable, checked the same way wherever a save crosses a boundary: the server before it
// writes one to disk and when it reads one back (api/save, lib/server/db.ts), and the browser when it takes one up
// (lib/save.ts). A save that fails is reported as unreadable rather than loaded: loadFromSave takes the fields below as
// they are, with no default (persistence.ts's 'raw' rows), so a save without one threw after the store had already
// taken the rest — and the menu, told only "no save", sent Continue on to character creation, whose first autosave
// wrote a new game over it.
import type { SaveGame } from '@/game/types';
import SIZES_V4 from './pieceSizes.v4.json';
import { usable } from './saveParts';

/** The version toSave() stamps (persistence.ts's buildSave). A save from a newer game is refused rather than loaded by
 *  an older one and written back without whatever it did not know. */
export const SAVE_VERSION = 10;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** One step up the save's history: a save of version `v` (its key) rewritten as one of `v + 1`. Each change to the
 *  save's shape that an older game could not load as it is raises SAVE_VERSION and adds its step here. The save it is
 *  handed has not been looked at yet (checkSave), and what it knows of the game is written into it: the game as it was
 *  then, whatever has become of it since. */
export type SaveMigration = (save: Record<string, unknown>) => Record<string, unknown>;
export const SAVE_MIGRATIONS: Readonly<Record<number, SaveMigration>> = {
  // G-06 · the plunder ledger: what raiders got away with, an empty one for a save from before raiders took goods. An
  // older game would load a save that has one, and write it back without it
  1: (save) => ({ ...save, plunder: save.plunder ?? {} }),
  2: challengeGroundsTurned,
  3: challengeGroundsLowered,
  4: piecesOfTheirModelsSize,
  5: madeThingsOneByOne,
  // 6: talents are no longer bought, but wake on a shield that the player lays (`mosaic`, game/mosaic/). A save without one gets
  // it as it is loaded, so there is nothing to rewrite here; but an older game would write it back without it
  7: crestedPlatesOfGold,
  8: challengeGroundsLaidAnew,
  9: worldsJoinedIntoOneRealm,
};

/** The maps of Richard's six challenge grounds were drawn mirrored, left for right, about the line that runs north and
 *  south through the middle of each. Now they are not, and whatever stands on one goes where its spot of the map went.
 *  The player's plot moves as one with all that is on it, by whole steps of 14 m, which both grids he builds on go into;
 *  the pieces that are Richard's, and any off the plot, each move by themselves, and are turned the other way about. */
function challengeGroundsTurned(save: Record<string, unknown>): Record<string, unknown> {
  type Piece = { type: string; world?: string | null; x: number; z: number; rot: number; yaw?: number };
  const richards = ['c4_cannon', 'c4_catapult', 'c5_jail', 'c5_bench', 'c6_bench'];
  let { buildings, claimedWorlds } = save;
  for (let k = 0; k < 6; k++) {
    const ground = `challenge-${k + 1}`, middle = 650 * k - 4200;
    const plot = isRecord(claimedWorlds) && isRecord(claimedWorlds[ground]) ? claimedWorlds[ground] as { x: number; z: number } : null;
    const east = plot ? Math.round((2 * (middle - plot.x)) / 14) * 14 : 0;
    const onPlot = (b: Piece) => !!plot && !richards.includes(b.type) && Math.abs(b.x - plot.x) <= 14 && Math.abs(b.z - plot.z) <= 14;
    if (plot) claimedWorlds = { ...(claimedWorlds as object), [ground]: { ...plot, x: plot.x + east } };
    if (Array.isArray(buildings)) {
      buildings = (buildings as Piece[]).map((b) => {
        if (b?.world !== ground) return b;
        if (onPlot(b)) return { ...b, x: b.x + east };
        return { ...b, x: 2 * middle - b.x, rot: (4 - b.rot) % 4, ...(b.yaw !== undefined && { yaw: -b.yaw }) };
      });
    }
  }
  return { ...save, buildings, claimedWorlds };
}

/** The roads of Richard's six challenge grounds hung in the air over the meadow they belong on. They have come down to it,
 *  and whatever stands on one, or on what is higher there, comes down with it; what stands on the meadow stays. A plot is on
 *  the one or on the other, with all that is on it. */
function challengeGroundsLowered(save: Record<string, unknown>): Record<string, unknown> {
  type Piece = { world?: string | null; x: number; z: number; y?: number };
  let { buildings, claimedWorlds } = save;
  for (let k = 1; k <= 6; k++) {
    const ground = `challenge-${k}`, by = k === 1 ? 5.211 : 19.52;
    const down = (y: number) => Math.round((y - by) * 1000) / 1000;
    const plot = isRecord(claimedWorlds) && isRecord(claimedWorlds[ground]) ? claimedWorlds[ground] as { x: number; z: number; groundY: number } : null;
    const onPlot = (b: Piece) => !!plot && Math.abs(b.x - plot.x) <= 14 && Math.abs(b.z - plot.z) <= 14;
    if (plot && plot.groundY >= by) claimedWorlds = { ...(claimedWorlds as object), [ground]: { ...plot, groundY: down(plot.groundY) } };
    if (Array.isArray(buildings)) {
      buildings = (buildings as Piece[]).map((b) => (
        b?.world === ground && b.y !== undefined && (onPlot(b) ? plot!.groundY : b.y) >= by ? { ...b, y: down(b.y) } : b));
    }
  }
  return { ...save, buildings, claimedWorlds };
}

/** A piece has come to be as large as its model is. From here on a save tells how large its pieces were when it was written
 *  (`sizes`: game/stacks.ts puts what stands on one back on top of it), and this is how large they had been until then: all
 *  that one can stand on. And the Weapons Rack was a whole guard tower of the original's, no taller than a figure: that is
 *  now the tower it is, and what was built as a rack is one. */
function piecesOfTheirModelsSize(save: Record<string, unknown>): Record<string, unknown> {
  const rack = (type: unknown) => (type === 'oc6094-1' ? 'weapons_rack' : type);
  const racked = (pieces: unknown) => (Array.isArray(pieces) ? pieces.map((b) => (
    isRecord(b) ? { ...b, type: rack(b.type), ...(b.baseType !== undefined && { baseType: rack(b.baseType) }) } : b)) : pieces);
  const { buildings, customBlueprints: drawn } = save;
  return {
    ...save, sizes: SIZES_V4, buildings: racked(buildings),
    ...(Array.isArray(drawn) && { customBlueprints: drawn.map((bp) => (isRecord(bp) ? { ...bp, pieces: racked(bp.pieces) } : bp)) }),
  };
}

/** Swords, shields and helmets were only counted: so many in the satchel, so many in the Armory, and what each guard and Tam
 *  were armed with. How worn a weapon was, was kept once for its whole kind. From here on each is one of its own
 *  (game/crafting/pieces.ts), and this is what the forge had made them of until then. The counts stay beside them. (Of more
 *  than a thousand of the same in one place, the rest are only counted, as before.) */
function madeThingsOneByOne(save: Record<string, unknown>): Record<string, unknown> {
  const rungs = { base: 'iron', forged: 'blued', crested: 'silver', legendary: 'gold' };
  const kinds = {
    sword: ['base', 'forged', 'crested', 'legendary'], halberd: ['base', 'forged', 'crested', 'legendary'], spear: ['base'],
    crossbow: ['base'], longbow: ['base'], shield: ['base'], helmet: ['base'], chestplate: ['base', 'forged', 'crested'],
  } as Record<string, (keyof typeof rungs)[]>;
  const pieces: { id: string; kind: string; plan: string; metal: string; grip: 'plain'; jewels: []; condition: number; at: string }[] = [];
  const has = (at: string, stock: unknown) => {
    if (!isRecord(stock)) return;
    for (const [kind, plans] of Object.entries(kinds)) {
      for (const plan of plans) {
        const many = Math.min(1000, Number(stock[plan === 'base' ? kind : `${kind}_${plan}`] ?? 0));
        for (let n = 1; n <= many; n++) pieces.push({ id: `m${pieces.length + 1}`, kind, plan, metal: rungs[plan], grip: 'plain', jewels: [], condition: 100, at });
      }
    }
  };
  const isArmed = (who: unknown) => {
    if (!isRecord(who)) return {};
    const { loadout, loadoutTier: tier = 'base' } = who, { helmet, chestplate: plate } = isRecord(who.gear) ? who.gear : {};
    const weapon = { sword_shield: 'sword', halberd: 'halberd', bow: 'crossbow' }[loadout as string];
    return {
      ...(weapon && { [weapon === 'crossbow' || tier === 'base' ? weapon : `${weapon}_${tier}`]: 1 }), ...(weapon === 'sword' && { shield: 1 }),
      ...(helmet ? { helmet: 1 } : {}), ...(plate ? { [plate === true || plate === 'iron' ? 'chestplate' : `chestplate_${plate}`]: 1 } : {}),
    };
  };
  has('satchel', save.inventory);
  has('armory', save.armory);
  if (Array.isArray(save.villagers)) for (const v of save.villagers) if (isRecord(v)) has(String(v.id), isArmed(v));
  has('tam', isArmed(save.companion));

  // the wear was that of the finest of its kind, which is the one in hand
  const durability = isRecord(save.durability) ? { ...save.durability } : {};
  for (const kind of ['sword', 'halberd', 'spear']) {
    const own = pieces.filter((piece) => piece.at === 'satchel' && piece.kind === kind), finest = own.at(-1)?.plan;
    const [inHand, another] = own.filter((piece) => piece.plan === finest), worn = durability[kind];
    if (!inHand || typeof worn !== 'number') continue;
    inHand.condition = worn;
    if (worn <= 0 && another) durability[kind] = 100; // one is blunt, and the other is taken up
  }
  return { ...save, pieces, durability };
}

/** A chestplate with the castle's crest was written down as one of silver, like a crested sword, and yet its edges have always been
 *  drawn in gold. From here on armor shows the metal it is written down as, and nobody had chosen that one: so it is gold. */
function crestedPlatesOfGold(save: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(save.pieces)) return save;
  return { ...save, pieces: save.pieces.map((it: unknown) => (isRecord(it) && it.kind === 'chestplate' && it.plan === 'crested' && it.metal === 'silver' ? { ...it, metal: 'gold' } : it)) };
}

/** Richard's six challenge grounds were the original's maps, drawn four times as large as the people on them. They are laid anew
 *  now, as large as life, and all of it is lower: the roads, the castles, and the platform of the third, which was 25 m up and is 3.5 m.
 *  So whatever the player has there comes down to the field. Their plot stays where it is, and what is on it stands on it as before,
 *  unless some of that would be in the new castle or the platform: then the plot moves as one, by whole steps of 14 m (which both
 *  grids one builds on go into), to the nearest place that has room for it. Of what is off the plot, a cannon that was up on the
 *  platform is up there again, and Richard's cannon and his catapult are where his challenge has them now. */
function challengeGroundsLaidAnew(save: Record<string, unknown>): Record<string, unknown> {
  type Piece = { type: string; world?: string | null; x: number; z: number; y?: number };
  type Plot = { x: number; z: number; groundY: number };
  type Room = readonly [west: number, north: number, east: number, south: number];
  /** the foot of each castle's bridge, how far one can walk there, and where its challenge sets something up */
  const grounds: { foot: number; radius: number; kept: Room[] }[] = [
    { foot: 58, radius: 175, kept: [[-39, -32, 28, -20]] }, { foot: 36, radius: 190, kept: [[-50, -58, -30, -38]] }, { foot: 40, radius: 185, kept: [] },
    { foot: 40, radius: 235, kept: [[-18, -86, 18, -46]] }, { foot: -40, radius: 260, kept: [[-2, -122, 20, -100]] }, { foot: -30, radius: 235, kept: [[-30, -112, 18, -72]] },
  ];
  const PLATFORM = { x0: 23.3, x1: 41.5, z0: -25.3, z1: -12.7, top: 3.5 }, ROAD = 0.07, HALF = 14, STEP = 14;
  const RICHARDS: Record<string, { x: number; z: number; y: number }> = { c4_cannon: { x: -3.2, z: -42, y: ROAD }, c4_catapult: { x: 14, z: -62, y: 0 } };
  const meet = ([a, b, c, d]: Room, [e, f, g, h]: Room) => a < g && e < c && b < h && f < d;
  const near = (at: { x: number; z: number }, by: number): Room => [at.x - by, at.z - by, at.x + by, at.z + by];
  let { buildings, claimedWorlds } = save;
  grounds.forEach(({ foot, radius, kept }, k) => {
    const ground = `challenge-${k + 1}`, mx = 650 * k - 4200, mz = -4200;
    const own = <T extends { x: number; z: number }>(of: T): T => ({ ...of, x: of.x - mx, z: of.z - mz });
    const back = <T extends { x: number; z: number }>(of: T): T => ({ ...of, x: Math.round((of.x + mx) * 1e4) / 1e4, z: Math.round((of.z + mz) * 1e4) / 1e4 });
    const claimed = isRecord(claimedWorlds) && isRecord(claimedWorlds[ground]) ? claimedWorlds[ground] as unknown as Plot : null, plot = claimed && own(claimed);
    const here = (Array.isArray(buildings) ? buildings as Piece[] : []).filter((b) => b?.world === ground);
    const onPlot = (b: Piece) => !!plot && !(b.type in RICHARDS) && Math.abs(b.x - mx - plot.x) <= HALF && Math.abs(b.z - mz - plot.z) <= HALF;
    const castle: Room = [-9.5, foot - 2, 9.5, foot + 14], solid: Room[] = k === 2 ? [castle, [5, -26.5, 42.5, -11.5]] : [castle];
    // where the plot goes: nowhere, unless its middle or a piece on it is in something
    let [east, south] = [0, 0];
    if (plot && solid.some((room) => meet(room, near(plot, 1)) || here.some((b) => onPlot(b) && meet(room, near(own(b), 4))))) {
      const steps = Array.from({ length: 17 }, (_, i) => (i - 8) * STEP), rooms = [...solid, ...kept];
      const ways = steps.flatMap((x) => steps.map((z) => ({ x, z }))).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
      const way = ways.find(({ x, z }) => {
        const to = { x: plot.x + x, z: plot.z + z };
        return Math.hypot(to.x, to.z) < radius - 1.5 * HALF && !rooms.some((room) => meet(room, near(to, HALF)));
      });
      if (way) [east, south] = [way.x, way.z];
    }
    if (claimed) claimedWorlds = { ...(claimedWorlds as object), [ground]: { ...claimed, x: claimed.x + east, z: claimed.z + south, groundY: 0 } };
    if (!here.length) return;
    buildings = (buildings as Piece[]).map((b) => {
      if (b?.world !== ground) return b;
      if (onPlot(b)) {
        return { ...b, x: b.x + east, z: b.z + south, ...(b.y !== undefined && { y: Math.round(Math.max(0, b.y - claimed!.groundY) * 1e4) / 1e4 }) };
      }
      if (b.type in RICHARDS) return back({ ...b, ...RICHARDS[b.type] });
      const { x, z } = own(b), { x0, x1, z0, z1, top } = PLATFORM;
      if (k === 2 && x > x0 && x < x1 && z > z0 && z < z1) return { ...b, y: top };
      // (what stood where the ramp goes up now, or the castle stands, is beside that)
      if (k === 2 && x > 5 && x < 42.5 && z > -26.5 && z < -11.5) return back({ ...b, x: 0, z, y: ROAD });
      if (meet(castle, near({ x, z }, 2))) return back({ ...b, x: x < 0 ? -14 : 14, z, y: 0 });
      return { ...b, ...(b.y !== undefined && { y: 0 }) };
    });
  });
  return { ...save, buildings, claimedWorlds };
}

/** The eight worlds lay side by side far off the homestead, 300 m apart, each over the edges of the next. They have been set down
 *  round it on one map, and three of them turned there, so that their passes look home. Whatever a player had claimed, built or
 *  planted in one goes along with it: to the spot of its map where it was, and turned with it. (All of it goes by whole steps of
 *  14 m, which both grids he builds on go into. How high it lies stays the same.) */
function worldsJoinedIntoOneRealm(save: Record<string, unknown>): Record<string, unknown> {
  // where the middle of each was and where it is, and how many quarters it was turned, clockwise from above
  const moved: Record<string, [wasX: number, wasZ: number, x: number, z: number, quarters: number]> = {
    'template-01': [1000, 1000, 972, -904, 0], 'template-02': [1300, 1000, 1608, 132, 0], 'template-03': [1600, 1000, 1152, 1140, 0],
    'template-04': [1900, 1000, -1432, -1436, 0], 'template-05': [2200, 1000, -800, 680, 2], 'template-06': [2500, 1000, -48, 1800, 1],
    'template-07': [2800, 1000, -148, -1484, 3], 'template-08': [3100, 1000, -1828, -8, 0],
  };
  const along = (world: unknown, it: unknown): unknown => {
    const by = typeof world === 'string' ? moved[world] : undefined;
    if (!by || !isRecord(it) || typeof it.x !== 'number' || typeof it.z !== 'number') return it;
    const [wasX, wasZ, x, z, quarters] = by, to = { ...it };
    let [east, south] = [it.x - wasX, it.z - wasZ];
    for (let i = 0; i < quarters; i++) [east, south] = [-south, east];
    [to.x, to.z] = [x + east, z + south];
    if (typeof it.rot === 'number') to.rot = (((it.rot - quarters) % 4) + 4) % 4;
    if (typeof it.yaw === 'number') to.yaw = Math.atan2(Math.sin(it.yaw - quarters * (Math.PI / 2)), Math.cos(it.yaw - quarters * (Math.PI / 2)));
    if (quarters % 2 && 'halfX' in it && 'halfZ' in it) [to.halfX, to.halfZ] = [it.halfZ, it.halfX];
    return to;
  };
  const worldOf = (it: unknown) => (isRecord(it) ? it.world : undefined);
  const { buildings, claimedWorlds, cultivatedPlots } = save;
  return {
    ...save,
    ...(Array.isArray(buildings) && { buildings: buildings.map((b) => along(worldOf(b), b)) }),
    ...(isRecord(claimedWorlds) && { claimedWorlds: Object.fromEntries(Object.entries(claimedWorlds).map(([world, plot]) => [world, along(world, plot)])) }),
    ...(isRecord(cultivatedPlots) && { cultivatedPlots: Object.fromEntries(Object.entries(cultivatedPlots).map(([id, plot]) => [id, along(worldOf(plot), plot)])) }),
  };
}

/** `save` brought up to version `to`, a step at a time and in order (a save with no version is taken as the first, and
 *  stamped; a version with no step only re-stamped). A save already there is handed back as it is. Its version must be
 *  a whole number from 1 — checkSave refuses any other before it gets here. */
export function migrateSave(
  save: Record<string, unknown>, migrations: Readonly<Record<number, SaveMigration>> = SAVE_MIGRATIONS, to = SAVE_VERSION,
): Record<string, unknown> {
  let out = save;
  for (let v = typeof save.version === 'number' ? save.version : 1; v < to; v++) out = { ...(migrations[v]?.(out) ?? out), version: v + 1 };
  return out.version === undefined ? { ...out, version: to } : out;
}

/** The longest a save's JSON may run, in characters: far past any real holdfast's, short of filling the server's
 *  disk from one request. */
export const MAX_SAVE_LENGTH = 4 * 1024 * 1024;

/** The fields loadFromSave takes with no default (persistence.ts's `load: 'raw'` rows), and the kind of value each must
 *  be. saveSchema.test.ts holds this list to that table. */
export const REQUIRED_SAVE_FIELDS = {
  character: 'record',
  inventory: 'record',
  unlocks: 'list',
  completedQuests: 'list',
  questProgress: 'record',
  buildings: 'list',
} as const;

/** A save that can be loaded (`damaged`: without some of what was in it, which could not be used: saveParts.ts), or why it cannot — `problem` reads after "could not be read: "; `newer` marks one that is
 *  whole but from a newer game, which nothing may fall back past, or overwrite without keeping. */
export type SaveCheck = { ok: true; save: SaveGame; damaged?: true } | { ok: false; problem: string; newer?: true };

export function checkSave(raw: unknown): SaveCheck {
  if (!isRecord(raw)) return { ok: false, problem: 'it is not a save at all' };
  // a save with no version at all is taken as the first: every one this game has written carries it
  if (raw.version !== undefined && typeof raw.version !== 'number') return { ok: false, problem: 'its version is not a number' };
  // and one no game ever wrote is refused before migrateSave counts up from it: from -1e300 its v++ never moves (a
  // request that stalls the server for every player), and from 0.5 it lands on a 1.5 that every later load refuses
  if (typeof raw.version === 'number' && !(Number.isInteger(raw.version) && raw.version >= 1)) {
    return { ok: false, problem: `its version is not one the game ever wrote (${raw.version})` };
  }
  if (typeof raw.version === 'number' && raw.version > SAVE_VERSION) {
    return { ok: false, problem: `it was made by a newer version of the game (save version ${raw.version})`, newer: true };
  }
  // an older save is checked as this game will load it
  let v: Record<string, unknown>, lost: number;
  try {
    ({ save: v, lost } = usable(migrateSave(raw)));
  } catch {
    return { ok: false, problem: 'it is too damaged to be read' };
  }
  for (const [k, kind] of Object.entries(REQUIRED_SAVE_FIELDS)) {
    if (kind === 'list' ? !Array.isArray(v[k]) : !isRecord(v[k])) return { ok: false, problem: `its ${k} is missing or damaged` };
  }
  return { ok: true, save: v as unknown as SaveGame, ...(lost > 0 && { damaged: true as const }) };
}

/** A save's JSON text, parsed and checked. */
export function parseSave(text: string): SaveCheck {
  if (text.length > MAX_SAVE_LENGTH) return { ok: false, problem: 'it is far too large' };
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return { ok: false, problem: 'it is not valid JSON' };
  }
  return checkSave(v);
}
