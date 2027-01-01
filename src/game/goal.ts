// What the player is at now, and where to go for it. The card that says what there is to do (components/hud/taskWords.ts) and the
// map that marks the place for it (atlas/marks.ts) both ask here, so that they are never at two different things.
import { nearestTo } from '@/lib/math';
import { arenaState, type ArenaEnvId } from './arena';
import { battle, type BattleGoal } from './battleGoal';
import { buildingsIn, byWorld } from './byWorld';
import { campaignObjective, campaignWhere } from './campaign';
import { BUILDABLE_BY_ID } from './data/buildables';
import { BANNER_AT, looksFor, type FindId } from './data/finds';
import { groundOpen, GROUND_BY_ID, GROUNDS, stoneOf } from './data/grounds';
import { GUILD_BY_ID } from './data/guilds';
import { courtHere, INTERIOR_RESIDENTS, isNpcPresent, NPC_BY_ID, NPCS, errandById, type SideQuestDef } from './data/npcs';
import { RECIPES } from './data/recipes';
import { livesIn } from './data/villagers';
import { CEDRIC_CAMP, CEDRIC_WORLD, SIGNPOST } from './data/world';
import { dungeonState, type DungeonRoom } from './dungeon';
import { worldEnv } from './env';
import { yieldOf } from './mill';
import { npcMobs } from './npcMobs';
import { GATES } from './realm/lines.data';
import { HOME_REACH, inRealm } from './realm/plan';
import { boundFor, nextOnTheWay } from './travel/bound';
import { activeQuestOf, type GameState } from './store/gameStore';
import { trialRunning } from './trials';
import { isBuilt, type ItemId, type Quest, type Recipe, type ResourceNodeState } from './types';
import { villagerAt } from './villagerMobs';

type Asked = Pick<GameState, 'destination' | 'campaign' | 'buildings' | 'completedQuests' | 'questProgress' | 'sideQuest' | 'trackedQuest' | 'inventory'>;
type Known = Asked & Pick<GameState, 'villagers' | 'nodes' | 'plots' | 'landTier' | 'unlocks'>;
interface Spot { readonly x: number; readonly z: number }

/** what somebody is at: the Crypt's chambers, and the `rose` in the last of them for whoever is to draw that; the Arena's foes, a
 *  challenge of Richard's, a battle, a quest, an errand (`giver` is whose) */
export type Pursuit =
  | { of: 'crypt'; rooms: readonly DungeonRoom[]; rose?: DungeonRoom }
  | { of: 'arena'; env: ArenaEnvId }
  | { of: 'challenge'; name: string; objective: string }
  | { of: 'battle'; battle: BattleGoal }
  | { of: 'quest'; quest: Quest; done: Readonly<Record<string, number>> }
  | { of: 'errand'; errand: SideQuestDef; giver: string; have: number };

/** How far an errand has got. What was gathered for it has to be there still when it is handed over: whoever has built with it since
 *  has to get as much again. */
const gotFor = ({ kind, target }: SideQuestDef, have: number, { inventory }: Asked): number => (
  kind === 'gather' || kind === 'deliver' ? Math.min(have, inventory[target] ?? 0) : have
);

/** What there is to do now. It goes by where the player is: in the Crypt, in the Arena and at a challenge ground there is something
 *  to do there and then; anywhere else it is the quest they follow, or their errand (whichever of the two they track: the quest log
 *  switches). Null while a trial runs, and for whoever has done it all. */
export function pursuit(st: Asked): Pursuit | null {
  const { destination, sideQuest } = st, rooms = dungeonState.layout?.rooms, { active, env } = arenaState;
  if (rooms) return { of: 'crypt', rooms, rose: looksFor('sunkenRose', st) ? rooms.find(({ isBoss }) => isBoss) : undefined };
  if (active && env) return { of: 'arena', env };
  if (battle.now) return { of: 'battle', battle: battle.now };
  if (destination && trialRunning(destination)) return null;
  const asked = campaignObjective(destination, st.campaign, st.buildings);
  if (asked) return { of: 'challenge', ...asked };
  const quest = activeQuestOf(st.completedQuests), errand = sideQuest && errandById(sideQuest.npcId, sideQuest.questId);
  if (errand && (st.trackedQuest === 'side' || !quest)) return { of: 'errand', errand, giver: sideQuest.npcId, have: gotFor(errand, sideQuest.have, st) };
  return quest && { of: 'quest', quest, done: st.questProgress[quest.id] ?? {} };
}

/** whether this chamber's prisoner is free, and to be led out of the Crypt */
export const isLed = ({ objective, captiveFreed, cleared }: DungeonRoom): boolean => objective === 'escort' && captiveFreed && !cleared;

// ---- what there is to do first, to have something ----

/** a tree, a boulder, a vein of iron, a patch of herbs, the water */
type Source = (node: ResourceNodeState) => boolean;
const tree: Source = ({ kind }) => kind === 'tree', herbs: Source = ({ kind }) => kind === 'herb', water: Source = ({ kind }) => kind === 'fishing';
const vein: Source = ({ variant }) => variant === 'iron', boulder: Source = (node) => node.kind === 'rock' && !vein(node);
/** what gives a thing, and before the rest what gives the most of it */
const GIVES: Partial<Record<ItemId, readonly Source[]>> = { wood: [tree], flowers: [tree], stone: [boulder], iron_ore: [vein, boulder], herb: [herbs], fish: [water] };
/** what one has to have in hand for that, and to have learned */
const TOOL: Partial<Record<ItemId, ItemId>> = { stone: 'pickaxe', iron_ore: 'pickaxe', fish: 'fishing_rod' };
const LEARNED: Partial<Record<ItemId, string>> = { iron_ore: 'mining', fish: 'fishing' };

type First = { gather: ItemId } | { make: Recipe };
/** What somebody who has `left` in their satchel does first to get so many of a thing more: before a thing is made, whatever is
 *  lacking for it, and before one gathers the tool for that. (`left` is used up on the way.) */
function firstToGet(item: ItemId, many: number, left: GameState['inventory'], built: GameState['buildings']): First {
  const recipe = RECIPES.find(({ output }) => output === item), tool = TOOL[item];
  if (recipe) return firstToMake(recipe, many, left, built);
  return tool && !left[tool] ? firstToGet(tool, 1, left, built) : { gather: item };
}
function firstToMake(recipe: Recipe, many: number, left: GameState['inventory'], built: GameState['buildings']): First {
  const times = Math.ceil(many / yieldOf(recipe, built));
  for (const [item, each] of Object.entries(recipe.cost) as [ItemId, number][]) {
    const own = Math.min(each * times, left[item] ?? 0), first = own < each * times ? firstToGet(item, each * times - own, left, built) : null;
    left[item] = (left[item] ?? 0) - own;
    if (first && !('make' in first && first.make.station === 'hand')) return first; // (what is made by hand is made wherever one is)
  }
  return { make: recipe };
}

const nodesIn = byWorld<ResourceNodeState>();
const lockedLand = ({ ground }: ResourceNodeState, landTier: number): boolean => !!GROUND_BY_ID[ground ?? ''] && !groundOpen(GROUND_BY_ID[ground!], landTier);

/** Where one gathers a thing, which is at home and nowhere else: the nearest of it where the player may work, or where it will be
 *  back. If only land has it that is not theirs yet, the stone at its gate, where its deed is sold, and the first of those deeds. */
function toGather(item: ItemId, st: Known, from: Spot): Spot | null {
  const gives = GIVES[item] ?? [], skill = LEARNED[item];
  if (st.destination !== null || (skill && !st.unlocks.includes(skill))) return null;
  if (item === 'wheat') return toHarvest(st, from);
  const all = nodesIn(st.nodes, null).filter((node) => gives.some((does) => does(node))), open = all.filter((node) => !lockedLand(node, st.landTier));
  for (const does of gives) {
    const there = nearestTo(from, open.filter((node) => node.respawnAt === null && does(node)));
    if (there) return there;
  }
  if (open.length) return nearestTo(from, open);
  const lands = GROUNDS.filter(({ id }) => all.some(({ ground }) => ground === id)), next = Math.min(...lands.map(({ tier }) => tier));
  return nearestTo(from, lands.filter(({ tier }) => tier === next).map(stoneOf));
}
/** the nearest field where the wheat is ripe, or else one that is not sown, or else one where it grows */
function toHarvest(st: Known, from: Spot): Spot | null {
  const fields = buildingsIn(st.buildings, null).filter((b) => b.type === 'farmplot' && isBuilt(b));
  const where = (left: (left?: number) => boolean) => nearestTo(from, fields.filter(({ id }) => left(st.plots[id])));
  return where((left) => left === 0) ?? where((left) => left === undefined) ?? where(() => true);
}
/** where to go for that: to where the thing grows, or to the nearest bench, forge or fire in this world that it is made at */
function toDo(first: First, st: Known, from: Spot): Spot | null {
  if ('gather' in first) return toGather(first.gather, st, from);
  const { station, requiresUnlock: skill } = first.make;
  if (skill && !st.unlocks.includes(skill)) return null;
  return nearestTo(from, buildingsIn(st.buildings, st.destination).filter((b) => isBuilt(b) && BUILDABLE_BY_ID[b.type]?.station === station));
}
const toGet = (item: ItemId, many: number, st: Known, from: Spot): Spot | null => toDo(firstToGet(item, many, { ...st.inventory }, st.buildings), st, from);
function toMake(recipe: string, many: number, st: Known, from: Spot): Spot | null {
  const how = RECIPES.find(({ id }) => id === recipe);
  return how ? toDo(firstToMake(how, many, { ...st.inventory }, st.buildings), st, from) : null;
}

// ---- where somebody is ----

/** in which world somebody is, and where there; `at` is null while they are not to be seen */
interface Whereabouts { world: string | null; at: Spot | null }
/** where somebody is to be found: one of the court, somebody who has joined the homestead, a guild in its hall, Cedric in his camp, or
 *  whoever keeps one of the player's own buildings */
function whereIs(who: string, st: Known, from: Spot): Whereabouts | null {
  const world = st.destination, here = courtHere(st).find(({ id }) => id === who), joined = st.villagers.find(({ id }) => id === who);
  if (here) return { world, at: isNpcPresent(here, st.completedQuests, worldEnv.time) ? npcMobs[who] ?? here : null };
  if (joined) return { world: livesIn(joined), at: villagerAt(joined) };
  if (who in GUILD_BY_ID) return { world: GUILD_BY_ID[who].world, at: GUILD_BY_ID[who].hall };
  if (who === 'cedric') return { world: CEDRIC_WORLD, at: CEDRIC_CAMP };
  const keeps = Object.keys(INTERIOR_RESIDENTS).find((type) => INTERIOR_RESIDENTS[type].npc.id === who);
  if (keeps) return { world: null, at: nearestTo(from, buildingsIn(st.buildings, null).filter((b) => b.type === keeps && isBuilt(b))) }; // (doors open only at home)
  const npc = NPC_BY_ID[who];
  return npc ? { world: npc.world ?? null, at: npc } : null;
}
const gateOf = (place: string): Spot | null => { const gate = GATES[place]; return gate ? { x: gate[0], z: gate[1] } : null; };
/** The way there: the place itself, if it is in this world. Else at home the signpost, from which one travels. Out in the open country it
 *  is the gate of the place that they are bound for, or home, and in another place of the realm the gate they have to go out by first.
 *  From behind a door one has to be out again first, and that is no matter of walking. */
function wayTo(st: Known, there: Whereabouts | null, from: Spot): Spot | null {
  if (!there || there.world === st.destination) return there?.at ?? null;
  if (st.destination === null) return Math.max(Math.abs(from.x), Math.abs(from.z)) > HOME_REACH && there.world ? gateOf(there.world) ?? SIGNPOST : SIGNPOST;
  return gateOf(st.destination);
}

/** where a thing is that somebody is sent out for (data/finds.ts; the Crypt is dug anew each time, and one goes by what one is at there) */
const FOUND_AT: Record<FindId, Whereabouts> = { cedricsBanner: { world: BANNER_AT.world, at: BANNER_AT }, sunkenRose: { world: 'dungeon', at: null } };

function forAnErrand({ errand, giver, have }: Extract<Pursuit, { of: 'errand' }>, st: Known, from: Spot): Spot | null {
  const { kind, target, need } = errand;
  if (have >= need) return wayTo(st, whereIs((errand.deliverTo && NPCS.find(({ world }) => world === errand.deliverTo)?.id) || giver, st, from), from);
  switch (kind) {
    case 'gather': case 'deliver': return toGet(target, need - have, st, from);
    case 'craft': return toMake(target, need - have, st, from);
    case 'joust': return wayTo(st, whereIs('richard', st, from), from);
    case 'duel': return wayTo(st, whereIs('storm', st, from), from);
    case 'find': return wayTo(st, FOUND_AT[target], from);
    case 'event': case 'escort': case 'defend': {
      const goes = errand.takesTo ?? errand.deliverTo;
      return goes ? wayTo(st, { world: goes, at: null }, from) : null;
    }
    default: return null; // (one builds wherever one likes, lays stones in a window, and foes are on the map themselves)
  }
}
function forAQuest({ quest, done }: Extract<Pursuit, { of: 'quest' }>, st: Known, from: Spot): Spot | null {
  const next = quest.objectives.find(({ id, count }) => (done[id] ?? 0) < count), lacking = next ? next.count - (done[next.id] ?? 0) : 0;
  switch (next?.kind) {
    case 'gather': return toGet(next.target as ItemId, lacking, st, from);
    case 'craft': return toMake(next.target, lacking, st, from);
    case 'talk': return wayTo(st, whereIs(next.target, st, from), from);
    case 'visit': return wayTo(st, { world: next.target, at: null }, from);
    case 'held': return next.target === 'castle' ? wayTo(st, { world: CEDRIC_WORLD, at: CEDRIC_CAMP }, from) : next.target === 'ending' ? wayTo(st, { world: 'template-02', at: null }, from) : null;
    default: return null;
  }
}

/** Where to go for what there is to do now, for somebody who is at `from`; null if that is no matter of going anywhere. */
export function goalOf(st: Known, from: Spot): Spot | null {
  const at = pursuit(st), bound = boundFor();
  // (they have asked to be shown the way to a place)
  if (bound && inRealm(st.destination)) return nextOnTheWay(bound, st.destination, from.x, from.z);
  switch (at?.of) {
    case 'crypt': return at.rooms.some(isLed) ? dungeonState.layout!.entryPos : at.rose?.cleared ? { x: at.rose.cx, z: at.rose.cz } : null; // (its guardian comes first)
    case 'challenge': return campaignWhere(st.destination, st.campaign, st.buildings);
    case 'quest': return forAQuest(at, st, from);
    case 'errand': return forAnErrand(at, st, from);
    default: return null;
  }
}
