// What the player is at now, and where they have to go for it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { arenaState } from './arena';
import { buildChallengeState } from './buildChallenge';
import { BANNER_AT } from './data/finds';
import { GROUNDS, stoneOf } from './data/grounds';
import { GUILD_BY_ID } from './data/guilds';
import { NPC_BY_ID } from './data/npcs';
import { QUESTS } from './data/quests';
import { GATES } from './realm/lines.data';
import { CEDRIC_CAMP, CEDRIC_WORLD, SIGNPOST } from './data/world';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { dungeonState, type DungeonRoom } from './dungeon';
import { worldEnv } from './env';
import { goalOf, isLed, pursuit } from './goal';
import { npcMobs, resetNpcMobs } from './npcMobs';
import { useGameStore, type GameState } from './store/gameStore';
import type { PlacedBuilding, ResourceNodeState } from './types';
import { villagerMobs } from './villagerMobs';

const HERE = { x: 0, z: 0 };
/** where to go once the game is so */
/** where the road to a place of the realm ends */
const gate = (place: string) => ({ x: GATES[place][0], z: GATES[place][1] });
const goal = (changes: Partial<GameState> = {}, from = HERE) => { useGameStore.setState(changes); return goalOf(game(), from); };
/** all the quests before this one are done, so that it is the one they follow */
const at = (questId: string, done: Record<string, number> = {}): Partial<GameState> => (
  { completedQuests: QUESTS.slice(0, QUESTS.findIndex(({ id }) => id === questId)).map(({ id }) => id), questProgress: { [questId]: done }, trackedQuest: 'main', sideQuest: null }
);
const errand = (npcId: string, questId: string, have = 0): Partial<GameState> => ({ sideQuest: { npcId, questId, have }, trackedQuest: 'side' });
/** what one needs to work anything, and to have learned */
const TOOLS = { pickaxe: 1, fishing_rod: 1 }, ABLE: Partial<GameState> = { inventory: TOOLS, unlocks: ['mining', 'fishing', 'smithing'] };
const DAY = 0.45, NIGHT = 0.95;
const node = (kind: string, x: number, z: number, more: Partial<ResourceNodeState> = {}) => (
  { id: `${kind} ${x} ${z}`, kind, x, z, scale: 1, hp: 3, respawnAt: null, variant: 'plain', ...more } as unknown as ResourceNodeState
);
const building = (type: string, x: number, z: number, more: Partial<PlacedBuilding> = {}) => ({ id: `${type} ${x} ${z}`, type, x, z, rot: 0, hp: 1, maxHp: 1, ...more }) as PlacedBuilding;
const room = (of: Partial<DungeonRoom>) => ({ objective: 'combat', cleared: false, captiveFreed: false, ...of }) as DungeonRoom;
const forget = () => {
  resetNpcMobs();
  for (const id of Object.keys(villagerMobs)) delete villagerMobs[id];
  dungeonState.layout = null;
  Object.assign(arenaState, { active: false, env: null });
  buildChallengeState.active = false;
};

beforeEach(() => { forget(); begin({ nodes: [], buildings: [], villagers: [], inventory: {} }); worldEnv.time = DAY; });
afterEach(() => { forget(); worldEnv.time = DAY; });

describe('what they are at', () => {
  const of = (changes: Partial<GameState> = {}) => { useGameStore.setState(changes); return pursuit(game())?.of; };

  it('is what there is to do where they are, before any quest', () => {
    const ground = 'challenge-1', campaign = { [ground]: 0 };
    expect(of({ destination: ground, campaign })).toBe('challenge');
    buildChallengeState.active = true;
    expect([of(), of({ destination: null })]).toEqual([undefined, 'quest']); // (a trial of its own is told elsewhere)
    Object.assign(arenaState, { active: true, env: 'snow' });
    expect(pursuit(game())).toEqual({ of: 'arena', env: 'snow' });
    dungeonState.layout = { rooms: [room({})] } as never;
    expect(of()).toBe('crypt');
  });

  it('is else the quest or the errand, whichever they track, and the errand once there is no quest left', () => {
    expect(of({ ...errand('queen', 'q_flowers', 1), inventory: { flowers: 1 } })).toBe('errand');
    expect(pursuit(game())).toMatchObject({ giver: 'queen', have: 1, errand: { target: 'flowers' } });
    expect(of({ trackedQuest: 'main' })).toBe('quest');
    expect(of({ completedQuests: QUESTS.map(({ id }) => id) })).toBe('errand');
    expect(of({ sideQuest: null })).toBeUndefined();
    expect(goal()).toBeNull();
  });

  it('goes by what is still there of what was gathered: whoever has built with it since has to get as much again', () => {
    const have = (inventory: GameState['inventory'], more: Partial<GameState> = {}) => { useGameStore.setState({ ...more, inventory }); return pursuit(game()); };
    expect(have({ wood: 10 }, { ...errand('woodsmen', 'wm_haul', 10), nodes: [node('tree', 7, 7)] })).toMatchObject({ have: 10 });
    expect(goal()).toBe(SIGNPOST); // (to the lodge)
    expect(have({ wood: 4 })).toMatchObject({ have: 4 });
    expect(goal()).toMatchObject({ x: 7 });
    expect(have({ wood: 50 }, errand('woodsmen', 'wm_haul', 3))).toMatchObject({ have: 3 }); // (what they had before does not count)
    expect(have({}, errand('farmer_alric', 'al_haul_grain', 9))).toMatchObject({ have: 0 });
    expect(have({}, errand('woodsmen', 'wm_thin', 2))).toMatchObject({ have: 2 }); // (nobody hands over a foe)
  });
});

describe('where something is to be gathered', () => {
  const first = at('first_steps'); // (five logs)

  it('is where the nearest of it stands, or if all of it is taken, where that will be back', () => {
    const nodes = [node('tree', 50, 0), node('tree', -20, 0), node('tree', 4, 0, { respawnAt: 9 }), node('rock', 2, 0), node('tree', 1, 0, { world: 'template-01' })];
    expect(goal({ ...first, nodes })).toMatchObject({ x: -20, z: 0 });
    expect(goal({}, { x: 60, z: 0 })).toMatchObject({ x: 50, z: 0 });
    expect(goal({ nodes: nodes.slice(2) })).toMatchObject({ x: 4, z: 0 });
    expect(goal({ nodes: [] })).toBeNull();
  });

  it('is at home and nowhere else: what grows in another world is for the people of a settlement there', () => {
    const nodes = [node('tree', 1010, 1000, { world: 'template-01' }), node('tree', 5, 5)];
    expect(goal({ ...first, nodes, destination: 'template-01' }, { x: 1005, z: 1000 })).toBeNull();
    expect(goal({ destination: null })).toMatchObject({ x: 5 });
  });

  it('is on land that they have the deed for, even if all of it is taken there', () => {
    const far = GROUNDS.find(({ tier }) => tier > 0)!, nodes = [node('tree', far.x, far.z, { ground: far.id }), node('tree', 190, -190)];
    expect(goal({ ...first, landTier: 0, nodes }, far)).toMatchObject({ x: 190 });
    expect(goal({ landTier: far.tier }, far)).toMatchObject({ x: far.x, z: far.z });
    expect(goal({ landTier: 0, nodes: [nodes[0], node('tree', 190, -190, { respawnAt: 9 })] }, far)).toMatchObject({ x: 190 });
  });

  it('is else the stone that sells the first of the deeds they need for it, and not what they may not touch', () => {
    const [cheap] = [...GROUNDS].filter(({ tier }) => tier > 0).sort((a, b) => a.tier - b.tier), dear = GROUNDS.find(({ tier }) => tier > cheap.tier)!;
    const nodes = [cheap, dear].map(({ id, x, z }) => node('tree', x, z, { ground: id }));
    expect(goal({ ...first, landTier: 0, nodes }, dear)).toBe(stoneOf(cheap));
    expect(goal({ nodes: nodes.slice(1) }, cheap)).toBe(stoneOf(dear));
  });

  it.each([
    ['wood', 'j_wood', 'john', 'tree', 'plain'], ['wildflowers, which lie under trees', 'q_flowers', 'queen', 'tree', 'plain'], ['stone', 'mn_haul', 'miners', 'rock', 'plain'],
    ['iron', 'mn_ore', 'miners', 'rock', 'iron'], ['fish', 'j_fish', 'john', 'fishing', 'plain'],
  ])('is told by what gives it: %s', (_, questId, giver, kind, variant) => {
    const nodes = [node('herb', 1, 0), node(kind === 'tree' ? 'rock' : 'tree', 2, 0), node(kind, 30, 0, { variant } as never)];
    expect(goal({ ...ABLE, ...errand(giver, questId), nodes })).toMatchObject({ x: 30 });
  });

  it('is for stone never a vein, and for iron a boulder only where there is no vein, for that gives less of it', () => {
    const vein = node('rock', 50, 0, { variant: 'iron' } as never), boulder = node('rock', 3, 0);
    expect(goal({ ...ABLE, ...errand('miners', 'mn_haul'), nodes: [vein, boulder] }, vein)).toMatchObject({ x: 3 });
    expect(goal({ nodes: [vein] })).toBeNull();
    expect(goal({ ...errand('miners', 'mn_ore'), nodes: [vein, boulder] })).toMatchObject({ x: 50 });
    expect(goal({ nodes: [{ ...vein, respawnAt: 9 }, boulder] })).toMatchObject({ x: 3 });
    const { id, x, z } = GROUNDS.find(({ tier }) => tier > 0)!;
    expect(goal({ landTier: 0, nodes: [node('rock', x, z, { variant: 'iron', ground: id } as never), boulder] })).toMatchObject({ x: 3 });
  });

  it('is nowhere for what they have not learned to get yet', () => {
    const nodes = [node('rock', 3, 0), node('fishing', 9, 0)];
    expect(goal({ ...ABLE, ...errand('miners', 'mn_ore'), nodes, unlocks: ['fishing'] })).toBeNull();
    expect(goal(errand('john', 'j_fish'))).toMatchObject({ x: 9 });
    expect(goal({ unlocks: ['mining'] })).toBeNull();
    expect(goal(errand('miners', 'mn_ore'))).toMatchObject({ x: 3 });
  });

  it('is for wheat a field: a ripe one, or else one to be sown, or else one where it is growing', () => {
    const buildings = [building('farmplot', 1, 0, { built: 0.5 }), building('farmplot', 2, 0), building('farmplot', 20, 0), building('farmplot', 40, 0)], [, near, middle, far] = buildings.map(({ id }) => id);
    expect(goal({ ...errand('farmer_alric', 'al_scarecrow'), buildings, plots: { [near]: 60, [far]: 0 } })).toMatchObject({ x: 40 });
    expect(goal({ plots: { [near]: 60, [far]: 9 } })).toMatchObject({ x: 20 });
    expect(goal({ plots: { [near]: 60, [middle]: 9, [far]: 9 } })).toMatchObject({ x: 2 });
    expect(goal({ buildings: [] })).toBeNull();
  });
});

describe('where something is made', () => {
  const bench = building('workbench', 30, 0), forge = building('forge', 5, 0), fire = building('campfire', 2, 0);

  it('is the nearest bench, forge or fire that it asks for, once that is finished, with all in hand that it takes', () => {
    const buildings = [fire, bench, building('workbench', 9, 0, { built: 0.5 }), forge, building('workbench', 1, 0, { world: 'template-01' })];
    expect(goal({ ...ABLE, ...at('forge_ahead', { forge: 1 }), buildings, inventory: { ...TOOLS, iron_ore: 6, wood: 3 } })).toMatchObject({ x: 5 });
    expect(goal({ ...at('gone_fishing', { rod: 1, catch: 3 }), inventory: { fish: 2 } })).toMatchObject({ x: 2 });
    expect(goal({ ...at('stone_age'), buildings, inventory: { plank: 3, wood: 2 } })).toMatchObject({ x: 30 }); // (past one that is not finished)
    expect(goal({ buildings: [] })).toBeNull();
    expect(goal({ buildings, destination: 'template-01' })).toMatchObject({ x: 1 });
  });

  it('comes after whatever is lacking for it, one thing after the other', () => {
    const nodes = [node('tree', 60, 0), node('rock', 70, 0), node('fishing', 80, 0)], bars = (done: number, inventory: GameState['inventory']) => (
      goal({ ...at('forge_ahead', { forge: 1, bars: done }), inventory: { ...TOOLS, ...inventory } })?.x
    );
    useGameStore.setState({ ...ABLE, nodes, buildings: [bench, forge, fire] });
    // (a bar takes two of ore and a log, and there are three to be made)
    expect([bars(0, {}), bars(0, { iron_ore: 5, wood: 9 }), bars(0, { iron_ore: 6 }), bars(0, { iron_ore: 6, wood: 2 }), bars(0, { iron_ore: 6, wood: 3 })]).toEqual([70, 70, 60, 60, 5]);
    expect([bars(2, { iron_ore: 1, wood: 1 }), bars(2, { iron_ore: 2, wood: 1 })]).toEqual([70, 5]);
    expect(goal({ ...at('gone_fishing', { rod: 1, catch: 3 }), inventory: { ...TOOLS, fish: 1 } })).toMatchObject({ x: 80 });
  });

  it('and so do the tools: whoever has no pickaxe is led to the wood for one, and then to the bench', () => {
    useGameStore.setState({ ...ABLE, ...errand('miners', 'mn_haul'), nodes: [node('tree', 60, 0), node('rock', 70, 0)], buildings: [bench] });
    // (three planks, which one makes by hand of two logs, and two logs more)
    expect([{}, { wood: 3 }, { wood: 1, plank: 3 }, { wood: 4 }, { wood: 2, plank: 3 }, { wood: 3, plank: 1 }, { pickaxe: 1 }].map((inventory) => goal({ inventory })?.x)).toEqual([60, 60, 60, 30, 30, 30, 70]);
  });

  it('is nowhere for what one makes by hand, once there is wood for it', () => {
    const nodes = [node('tree', 60, 0)], planks = at('cozy_beginnings');
    expect(goal({ ...planks, nodes, inventory: { wood: 2 } })).toBeNull();
    expect(goal({ inventory: { wood: 1 } })).toMatchObject({ x: 60 });
    expect(goal({ ...errand('miller_beda', 'bd_haul_timber', 4), inventory: { plank: 4, wood: 2 } })).toBeNull();
    expect(goal({ inventory: { plank: 4, wood: 1 } })).toMatchObject({ x: 60 });
  });

  it('and building is no matter of going anywhere, nor is fighting', () => {
    expect(goal({ ...at('cozy_beginnings', { planks: 4 }), buildings: [building('workbench', 3, 3)] })).toBeNull();
    expect(goal(errand('woodsmen', 'wm_thin'))).toBeNull();
  });
});

describe('where somebody is to be found', () => {
  const john = NPC_BY_ID.john, meet = at('word_from_river', { go: 1 });

  it('is the signpost for whoever has to travel first; out in the country the gate of the place itself, and in another place its own, by which they go out', () => {
    for (const quest of [at('word_from_river'), meet]) expect(goal({ ...quest, destination: null })).toBe(SIGNPOST);
    for (const quest of [at('word_from_river'), meet]) expect(goal({ ...quest, destination: 'template-05' })).toEqual(gate('template-05'));
    expect(goal({ ...meet, destination: null }, { x: 700, z: 200 })).toEqual(gate(john.world!));
    expect(goal({ ...meet, destination: 'challenge-1' })).toBeNull(); // (behind a door)
  });

  it('is where they are at the moment, in their own world', () => {
    expect(goal({ ...meet, destination: 'template-01' })).toMatchObject({ x: john.x, z: john.z });
    npcMobs.john = { x: john.x + 7, z: john.z };
    expect(goal()).toBe(npcMobs.john);
  });

  it('is nowhere while they are not to be seen: the King holds court by day', () => {
    const { king } = NPC_BY_ID, audience = { ...at('royal_summons', { go: 1 }), destination: 'template-01' };
    expect(goal(audience)).toMatchObject({ x: king.x, z: king.z });
    worldEnv.time = NIGHT;
    expect(goal()).toBeNull();
    expect(goal(meet)).toMatchObject({ x: john.x, z: john.z }); // (he is there at all hours)
    expect(goal({ ...audience, destination: null })).toBe(SIGNPOST);
  });

  it('is at their old post, or with the people of the homestead once they have joined it, as long as they are to be seen', () => {
    const { farmer_alric: alric } = NPC_BY_ID, done = errand('farmer_alric', 'al_fence', 4);
    expect(goal(done)).toMatchObject({ x: alric.x, z: alric.z });
    villagerMobs.farmer_alric = { x: 5, z: 6 };
    const joined = [{ id: 'farmer_alric', name: 'Alric', job: 'farmer' }] as never;
    expect(goal({ villagers: joined })).toBe(villagerMobs.farmer_alric);
    villagerMobs.farmer_alric.indoors = 'a hut';
    expect(goal()).toBeNull();
    expect(goal({ destination: 'template-02' })).toEqual(gate('template-02'));
  });
});

describe('an errand that is done', () => {
  beforeEach(() => { useGameStore.setState({ inventory: { wood: 99, stone: 99, wheat: 99 } }); });

  it('leads to whoever gave it: to their guild’s hall, to their world, to Cedric’s camp', () => {
    const { world, hall } = GUILD_BY_ID.woodsmen, done = errand('woodsmen', 'wm_haul', 99);
    expect(goal({ ...done, destination: null })).toBe(SIGNPOST);
    expect(goal({ destination: world })).toMatchObject({ x: hall.x, z: hall.z });
    expect(goal({ ...errand('cedric', 'ced_stone', 8), destination: CEDRIC_WORLD })).toMatchObject({ x: CEDRIC_CAMP.x, z: CEDRIC_CAMP.z });
  });

  it('or to the building they keep, one that stands at home: its door opens nowhere else', () => {
    const away = { world: 'template-08' }, stores = [building('storehouse', 60, 0), building('storehouse', 20, 0), building('storehouse', 5, 0, { built: 0 }), building('storehouse', 3090, 1000, away)];
    expect(goal({ ...errand('corwin', 'cw_shelves', 6), destination: null, buildings: stores })).toMatchObject({ x: 20 });
    expect(goal({ destination: away.world }, { x: 3090, z: 1001 })).toEqual(gate(away.world));
    expect(goal({ destination: null, buildings: stores.slice(3) })).toBeNull();
  });

  it('or, if it was to be brought somewhere, to whoever lives there', () => {
    const [fenwick] = Object.values(NPC_BY_ID).filter(({ world }) => world === 'template-08');
    expect(goal({ ...errand('farmer_alric', 'al_haul_grain', 99), destination: 'template-08' })).toMatchObject({ x: fenwick.x, z: fenwick.z });
    expect(goal({ destination: null })).toBe(SIGNPOST);
  });

  it('and one of jousts or duels leads to whoever one rides or fights against', () => {
    const { richard, storm } = NPC_BY_ID;
    expect(goal({ ...errand('richard', 'r_lists'), destination: 'template-02' })).toMatchObject({ x: richard.x, z: richard.z });
    expect(goal({ ...errand('storm', 's_firstblood'), destination: 'template-06' })).toMatchObject({ x: storm.x, z: storm.z });
    expect(goal({ destination: null })).toBe(SIGNPOST);
  });
});

describe('something that one is sent out for', () => {
  const banner = (have = 0) => errand('king', 'k_banner', have), rose = (have = 0) => errand('queen', 'q_rose', have);

  it('is the banner where it flies, and then the King', () => {
    expect([null, BANNER_AT.world, 'template-08'].map((destination) => goal({ ...banner(), destination }))).toEqual([SIGNPOST, BANNER_AT, gate('template-08')]);
    expect(goal({ ...banner(1), destination: BANNER_AT.world })).toEqual(gate(BANNER_AT.world));
    expect(goal({ destination: NPC_BY_ID.king.world! })).toMatchObject({ x: NPC_BY_ID.king.x, z: NPC_BY_ID.king.z });
  });

  it('is the rose in the last chamber of the Crypt, once its guardian is beaten', () => {
    expect(goal({ ...rose(), destination: null })).toBe(SIGNPOST);
    const last = room({ isBoss: true, cx: 4210, cz: 4190 });
    dungeonState.layout = { rooms: [room({ cx: 4200, cz: 4200, cleared: true }), last], entryPos: { x: 4200, z: 4200 } } as never;
    expect(pursuit(game())).toMatchObject({ of: 'crypt', rose: last });
    expect(goal({ destination: 'dungeon' })).toBeNull();
    last.cleared = true;
    expect(goal()).toEqual({ x: 4210, z: 4190 });
    expect([goal(rose(1)), goal({ sideQuest: null })]).toEqual([null, null]); // (whoever has drawn it, and whoever is not out for it)
  });

  it('is nowhere if it is to be laid in the great hall: that is done in a window', () => {
    expect([goal({ ...errand('john', 'j_gate'), destination: null }), pursuit(game())]).toEqual([null, expect.objectContaining({ of: 'errand', have: 0 })]);
  });
});

describe('within walls and at a challenge ground', () => {
  it('is the way out of the Crypt for whoever leads its prisoner', () => {
    expect([room({ objective: 'escort' }), room({ objective: 'escort', captiveFreed: true }), room({ objective: 'escort', captiveFreed: true, cleared: true }), room({ captiveFreed: true })].map(isLed))
      .toEqual([false, true, false, false]);
    const entryPos = { x: 4200, z: 4212 }, cell = room({ objective: 'escort' });
    dungeonState.layout = { rooms: [room({}), cell], entryPos } as never;
    expect(goal({ destination: 'dungeon' })).toBeNull();
    cell.captiveFreed = true;
    expect(goal()).toBe(entryPos);
  });

  it('is nowhere in the arena, and at a challenge ground where Richard asks for something', () => {
    Object.assign(arenaState, { active: true, env: 'lava' });
    expect(goal({ destination: 'arena', nodes: [node('tree', 3, 3)] })).toBeNull();
    arenaState.active = false;
    const { origin } = WORLD_DESTINATION_BY_ID['challenge-1'], spots = Array.from({ length: 60 }, (_, beat) => goal({ destination: 'challenge-1', campaign: { 'challenge-1': beat } }, origin));
    const known = spots.filter((spot) => spot !== null);
    expect(known.length).toBeGreaterThan(3);
    for (const { x, z } of known) expect(Math.hypot(x - origin.x, z - origin.z)).toBeLessThan(175);
  });
});
