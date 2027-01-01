// What is in a save, part by part, and what each part must have for the game to be able to use it. A save can be damaged within one of its
// lists (half of a building, a villager without a name) and be whole otherwise. Then what cannot be used is left out, and the rest is
// loaded: one thing is lost that way, and not the holdfast.
//
// This asks only for what the game would fall over without, and never for what an older game did not write yet. Whether a building, a
// trade or an item is one the game still has, those who read it see for themselves.

/** What may stand in one place of a save: gives back what can be used of it, or `undefined` if none of it can. Each thing that is left out
 *  of it on the way is told to `lose`. */
type Shape = (it: unknown, lose: () => void) => unknown;

const isRecord = (it: unknown): it is Record<string, unknown> => typeof it === 'object' && it !== null && !Array.isArray(it);

const number: Shape = (it) => (Number.isFinite(it) ? it : undefined);
const text: Shape = (it) => (typeof it === 'string' ? it : undefined);
const flag: Shape = (it) => (typeof it === 'boolean' ? it : undefined);
/** the id of a thing of which there are many */
const id: Shape = (it) => (typeof it === 'string' && it.length > 0 ? it : undefined);
const anything: Shape = (it) => it;

/** (what is whole is handed back as it is, and not copied) */
const list = (each: Shape): Shape => (it, lose) => {
  if (!Array.isArray(it)) return undefined;
  const whole = it.map((one) => each(one, lose)), kept = whole.filter((one) => one !== undefined);
  for (let n = kept.length; n < it.length; n++) lose();
  return kept.length === it.length && whole.every((one, i) => one === it[i]) ? it : kept;
};
const table = (each: Shape): Shape => (it, lose) => {
  if (!isRecord(it)) return undefined;
  let same = true;
  const kept = Object.entries(it).flatMap(([key, was]): [string, unknown][] => {
    const one = each(was, lose);
    if (one !== was) same = false;
    if (one !== undefined || was === undefined) return [[key, one]];
    lose();
    return [];
  });
  return same ? it : Object.fromEntries(kept);
};
/** A thing with these parts: of no use without one it `needs`; one it `may` have is left out if it is damaged. */
const thing = (needs: Record<string, Shape>, may: Record<string, Shape> = {}): Shape => (it, lose) => {
  if (!isRecord(it)) return undefined;
  let out = it;
  const put = (key: string, one: unknown) => { if (one !== it[key]) out = { ...out, [key]: one }; };
  for (const [key, shape] of Object.entries(needs)) {
    const one = shape(it[key], lose);
    if (one === undefined) return undefined;
    put(key, one);
  }
  for (const [key, shape] of Object.entries(may)) {
    if (it[key] === undefined || it[key] === null) continue;
    const one = shape(it[key], lose);
    if (one === undefined) lose();
    put(key, one);
  }
  return out;
};

const numbers = table(number), words = list(text);
const PLACED = { x: number, z: number };
/** the parts on the sockets of a castle's foundation, and how whole each is */
const KEEP = { needs: { ...PLACED, parts: table(text) }, may: { y: number, rot: number, hp: numbers } };

/** Every part of a save that holds more than one plain value, and the plain ones that the game counts with. */
export const SAVE_PARTS = {
  character: thing({ name: text }, { headDonor: text, bodyDonor: text, armColor: number, handColor: number, legColor: number, hipColor: number }),
  inventory: numbers,
  xp: numbers,
  unlocks: words,
  completedQuests: words,
  questProgress: table(numbers),
  buildings: list(thing({ id, type: text, ...PLACED, rot: number }, { y: number, yaw: number, scale: number, built: number, baseType: text, world: text, skin: text })),
  sizes: table(anything),
  stoodAt: thing({ ...PLACED, yaw: number }),
  timeOfDay: number,
  dayCount: number,
  sideQuest: thing({ npcId: text, questId: text, have: number }),
  deeds: words,
  bestiary: words,
  challengeTiers: numbers,
  plots: numbers,
  gateOpen: table(flag),
  buildingHp: numbers,
  reputation: numbers,
  visitedWorlds: words,
  discoveredPois: words,
  loreSeen: words,
  cedricCaptures: number,
  cedricCapturedAtDay: number,
  allegiance: number,
  completedSideQuests: words,
  landTier: number,
  keep: thing(KEEP.needs, KEEP.may),
  sites: list(thing({ id: text, layout: text, ...KEEP.needs }, KEEP.may)),
  workshop: thing({ setNum: text, step: number }),
  builtSets: words,
  stabled: words,
  mounts: table(text),
  companion: thing({ xp: number, level: number }, { gear: thing({}) }),
  guildRanks: numbers,
  skillTree: words,
  attrSpent: numbers,
  dyes: words,
  durability: numbers,
  marketState: table(thing({ level: number, lastTradeAt: number })),
  perks: words,
  stats: thing({}, {
    playtimeSec: number, resourcesGathered: number, kills: number, distanceMeters: number, buildingsPlaced: number, goldEarnedLifetime: number,
    itemsCrafted: number, dungeonsCleared: number, nodesHarvested: numbers, buildingsByType: numbers, killsByKind: numbers,
  }),
  claimedWorlds: table(thing(PLACED, { groundY: number })),
  settlements: table(thing({ since: number }, {
    lastCollectedAt: number, lastRaidAt: number, growthTier: number, laid: number, growing: thing({ to: number, day: number }, { sites: words }), fetched: number,
    broken: table(text), raidedOn: number, siege: thing({ at: number }),
  })),
  caravans: table(thing({ from: text, to: text, item: text, amount: number, departedAt: number, etaMs: number }, { risk: number })),
  cultivatedPlots: table(thing({ id: text, ...PLACED, halfX: number, halfZ: number, stage: number, plantedAt: number }, { world: text, lastWateredAt: number })),
  waterworks: list(thing({ id, ...PLACED, halfX: number, halfZ: number }, { paid: number })),
  customBlueprints: list(thing({ id, name: text, pieces: list(thing({ type: text })) })),
  lastTaxAt: number,
  villagers: list(thing({ id, name: text, job: text }, {
    tradeXp: numbers, traits: words, level: number, xp: number, loadout: text, loadoutTier: text, stationId: text, garrison: text, hurtUntil: number, world: text, gear: thing({}),
  })),
  armory: numbers,
  pieces: list(thing({ id: text })), // (crafting/pieces.ts looks at the rest)
  dragonSieges: number,
  blackDragonSieges: number,
  cedricSieges: number,
  plunder: numbers,
  raidReport: thing({ outcome: text, lost: numbers, recovered: numbers, ruined: words, razed: words, downed: words }, { from: text, captain: text }),
  campaign: numbers,
  jailPaint: thing({}),
  hideouts: list(thing({ destination: text, strength: number, burntUntil: number, lastGrowthDay: number }, { captain: thing({}), fallen: list(thing({})) })),
  mosaic: thing({}), // (mosaic/old.ts looks at the rest)
  road: thing({}, { met: table(thing({ times: number, day: number })), notes: numbers, calm: number }),
  places: thing({}, { maze: number, thanked: number, dug: numbers, chess: thing({}), beaten: words, riddles: words, taken: numbers, won: words }),
  chronicle: list(thing({ kind: text, day: number }, { name: text, count: number })),
  prisoners: list(thing({ id: number, kind: text, name: text, day: number }, { band: text, jail: text, captain: thing({}) })),
  ravens: list(thing({ kind: text, day: number }, { world: text, name: text, days: number })),
  war: thing({}, { leans: numbers, moved: list(thing({ day: number, world: text, to: text, deed: text })), helped: numbers, castle: number, ending: thing({ as: text, day: number }) }),
  landmarks: thing({}, { vigil: number, raven: thing({ day: number, to: text }) }),
} satisfies Record<string, Shape>;

/** A save with all that can be used of it, and how many things had to be left out. What cannot be used as a whole is taken for absent,
 *  which every part may be that a game can do without (saveSchema.ts looks for the others). */
export function usable(save: Record<string, unknown>): { save: Record<string, unknown>; lost: number } {
  let lost = 0;
  const whole = thing({}, SAVE_PARTS)(save, () => { lost++; }) as Record<string, unknown>;
  return { save: whole, lost };
}
