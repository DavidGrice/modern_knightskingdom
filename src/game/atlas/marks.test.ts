// Who and what is marked on the map of the place the player is at.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ON_THE_MAP, type MapMark } from '@/lib/mapMarks';
import { foe } from '@/testing/foes';
import { begin, game } from '@/testing/session';
import { plate } from '@/testing/ground';
import { gameClock } from '../clock';
import { useEnemyStore } from '../combat';
import { GROUND_BY_ID, GROUNDS } from '../data/grounds';
import { GUILDS } from '../data/guilds';
import { HIDEOUT_AT, hideoutSpot } from '../data/hideouts';
import { NPC_BY_ID } from '../data/npcs';
import { MERCHANT_SPOT } from '../data/trade';
import { BATTLE_DOME, CEDRIC_CAMP, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD, SIGNPOST, SPAWN, STORM_WORLD } from '../data/world';
import { defenderState } from '../defenders';
import { raidPlan } from '../directors/state';
import { dungeonState } from '../dungeon';
import { useRoad } from '../encounters/onTheRoad';
import { worldEnv } from '../env';
import { goByFloorOf, mountGround, unmountGround } from '../ground';
import { clearMarks, markFoes } from '../markedFoes';
import { npcMobs, resetNpcMobs } from '../npcMobs';
import { horses, registerHorse } from '../riding';
import { useGameStore } from '../store/gameStore';
import type { GameState } from '../store/gameStore';
import type { PlacedBuilding, ResourceNodeState } from '../types';
import { villagerMobs } from '../villagerMobs';
import { marksHere } from './marks';

const DAY = 0.45, NIGHT = 0.95;
const marks = (changes: Partial<GameState> = {}, at = { x: 0, z: 0, reach: 80 }) => { useGameStore.setState(changes); return marksHere(game(), at); };
const pinned = (all: readonly MapMark[]) => all.flatMap(({ x, z, as }) => (typeof as === 'object' && 'pin' in as ? [{ pin: as.pin, hostile: as.hostile, x, z }] : []));
const found = (all: readonly MapMark[]) => all.flatMap(({ x, as, plain }) => (typeof as === 'object' && 'find' in as ? [[as.find, x, plain]] : []));
const signs = (all: readonly MapMark[], sign: string) => all.filter(({ as }) => as === sign);
const beads = (all: readonly MapMark[], what: string) => all.filter(({ bead }) => bead === what);
const node = (kind: string, x: number, z: number, more: Partial<ResourceNodeState> = {}) => (
  { id: `${kind} ${x} ${z}`, kind, x, z, scale: 1, hp: 3, respawnAt: null, variant: 'plain', ...more } as unknown as ResourceNodeState
);
const forget = () => {
  useEnemyStore.getState().clear();
  clearMarks();
  resetNpcMobs();
  for (const kept of [villagerMobs, defenderState, horses]) for (const id of Object.keys(kept)) delete kept[id];
  useRoad.setState({ folk: [], things: [], talk: null });
  raidPlan.sides = [];
  dungeonState.layout = null;
  worldEnv.time = DAY;
};

beforeEach(() => { forget(); begin({ nodes: [], buildings: [], villagers: [] }); worldEnv.time = DAY; });
afterEach(forget);

describe('the places one knows', () => {
  it('are at home the way out, the merchant while they are there, and a keep that stands', () => {
    const places = (changes = {}) => pinned(marks(changes)).filter(({ pin }) => pin !== 'people'); // (the two farmers of the village)
    const keep = { id: 'k', type: 'keep', x: 40, z: -30, rot: 0, hp: 1, maxHp: 1 } as unknown as PlacedBuilding;
    const { x, z } = MERCHANT_SPOT, [post, merchant] = [{ pin: 'pin', hostile: false, x: SIGNPOST.x, z: SIGNPOST.z }, { pin: 'coin', hostile: false, x, z }];
    expect(places()).toEqual([post, merchant]);
    worldEnv.time = NIGHT;
    expect(places({ buildings: [{ ...keep, built: 0.5 }] })).toEqual([post]);
    expect(places({ buildings: [keep] })).toEqual([post, { pin: 'keep', hostile: false, x: 40, z: -30 }]);
  });

  it('are in another world the hall of its guild, each with a mark of its own, and the land they have claimed', () => {
    expect(new Set(GUILDS.map(({ mark }) => mark)).size).toBe(GUILDS.length);
    for (const { world, hall, mark } of GUILDS) expect(pinned(marks({ destination: world }))).toContainEqual({ pin: mark, hostile: false, x: hall.x, z: hall.z });
    const claimed = marks({ destination: 'template-09', claimedWorlds: { 'template-09': { x: 3410, z: 990, groundY: 0 } } });
    expect(pinned(claimed)).toContainEqual({ pin: 'flag', hostile: false, x: 3410, z: 990 });
    expect(pinned(claimed).some(({ pin }) => pin === 'pin')).toBe(false);
  });

  it("are Cedric's camp once they know of it, and it is no friend's before he is beaten, or theirs", () => {
    const bull = (changes = {}) => pinned(marks({ destination: CEDRIC_WORLD, ...changes })).filter(({ pin }) => pin === 'bull');
    expect(bull()).toEqual([]);
    const it = { pin: 'bull', hostile: true, x: CEDRIC_CAMP.x, z: CEDRIC_CAMP.z };
    expect(bull({ completedQuests: [CEDRIC_REVEAL_QUEST] })).toEqual([it]);
    expect([bull({ alliance: 'leo' }), bull({ alliance: 'cedric' })]).toEqual([[it], [{ ...it, hostile: false }]]);
    expect(bull({ alliance: null, defeatedCedric: true })).toEqual([{ ...it, hostile: false }]);
  });

  it("are Storm's ring and the way out of the Crypt", () => {
    expect(pinned(marks({ destination: STORM_WORLD }))).toContainEqual({ pin: 'swords', hostile: false, x: BATTLE_DOME.x, z: BATTLE_DOME.z });
    expect(pinned(marks({ destination: 'dungeon' }))).toEqual([]);
    dungeonState.layout = { rooms: [], entryPos: { x: 4200, z: 4210 } } as never;
    expect(pinned(marks({ destination: 'dungeon' }))).toEqual([{ pin: 'gate', hostile: false, x: 4200, z: 4210 }]);
  });

  it('are none at all in a room: one sees all of it', () => {
    raidPlan.sides = [0];
    foe(3, 3);
    expect(marks({ interior: 'a hut' })).toEqual([]);
  });
});

describe('what is on a pin', () => {
  const called = (all: readonly MapMark[]) => all.flatMap(({ called: it }) => (it ? [[it.name, it.of]] : []));

  it('says what it is called, and what kind of a thing it is; the merchant stands in their camp, which has a name itself', () => {
    const keep = { id: 'k', type: 'keep', x: 40, z: -30, rot: 0, hp: 1, maxHp: 1 } as unknown as PlacedBuilding;
    registerHorse('own', 'x', 12, 3).out = true;
    expect(called(marks({ buildings: [keep] }))).toEqual([
      ['The signpost', 'place'], ['Your keep', 'castle'], ['Alric', 'person'], ['Beda', 'person'], ['Your horse', 'person'],
    ]);
    const hideouts = [{ destination: 'template-03', strength: 3, scouted: true, burntUntil: 0, lastGrowthDay: 0 }];
    const [guild, wyeth, captain] = called(marks({ destination: 'template-03', hideouts, completedQuests: ['first_steps', 'cozy_beginnings', 'word_from_river'] }));
    expect([guild[1], wyeth, captain[1]]).toEqual(['place', ['Wyeth', 'person'], 'person']);
  });

  it('and what can be gathered, a villager and a foe say nothing', () => {
    villagerMobs.ann = { x: 4, z: 5 };
    foe(3, 3);
    const all = marks({ villagers: [{ id: 'ann', name: 'Ann', job: 'farmer' }, { id: 'farmer_alric', name: 'Alric', job: 'idle' }, { id: 'miller_beda', name: 'Beda', job: 'idle' }] as never, nodes: [node('rock', 0, 0)] });
    expect(called(all)).toEqual([['The signpost', 'place']]);
  });
});

describe('what can be gathered', () => {
  it('is told by its kind; trees are drawn with the land, and what has been taken is not there', () => {
    const nodes = [node('rock', 0, 0), node('herb', 20, 0), node('fishing', 40, 0), node('tree', 60, 0), node('rock', 80, 0, { respawnAt: 5 }), node('herb', 1020, 1000, { world: 'template-01' })];
    expect(found(marks({ nodes }))).toEqual([['stone', 0, 1], ['herb', 20, 1], ['fish', 40, 1]]);
    expect(found(marks({ destination: 'template-01' }))).toEqual([]); // (that is for the people of a settlement there: the player gathers at home)
  });

  it('is marked once where it lies close together, and iron before the stones round it', () => {
    const nodes = [node('rock', 0, 0), node('rock', 6, 0), node('rock', 9, 0), node('rock', 3, 0, { variant: 'iron' }), node('herb', 5, 5), node('rock', 11, 0.1)];
    expect(found(marks({ nodes }))).toEqual([['iron', 3, 1], ['stone', 11, 1]]);
  });

  it('is plain on land that they have no deed for, until they have it', () => {
    const { id, x, z, tier } = GROUND_BY_ID.quarry ?? GROUNDS.find((g) => g.tier > 0)!, nodes = [node('rock', x, z, { ground: id })];
    expect(found(marks({ nodes, landTier: tier - 1 }))).toEqual([['stone', x, 0.5]]);
    expect(found(marks({ landTier: tier }))).toEqual([['stone', x, 1]]);
  });
});

describe('people', () => {
  const villager = (id: string, more: object = {}) => ({ id, name: id, job: 'farmer', ...more });

  it('are where they are to be seen, the guards told from the others, and nobody who is in a house or lives elsewhere', () => {
    villagerMobs.ann = { x: 4, z: 5 };
    villagerMobs.ben = { x: 6, z: 7, indoors: 'hut' };
    villagerMobs.cid = { x: 1010, z: 1005 };
    defenderState.dora = { x: 8, z: 9 } as never;
    const villagers = [villager('ann'), villager('ben'), villager('cid', { world: 'template-01' }), villager('dora', { job: 'defender' }), villager('eve')] as never;
    const home = marks({ villagers });
    expect(signs(home, 'folk').map(({ x, z }) => [x, z])).toEqual([[4, 5]]);
    expect(signs(home, 'ally').map(({ x, z }) => [x, z])).toEqual([[8, 9]]);
    const away = marks({ destination: 'template-01' });
    expect([signs(away, 'folk').map(({ x, z }) => [x, z]), signs(away, 'ally')]).toEqual([[[1010, 1005]], []]);
  });

  it('are travelers on the road of this world', () => {
    useRoad.setState({ folk: [{ x: 1, z: 2, region: null }, { x: 3, z: 4, region: 'template-01' }] as never });
    expect(signs(marks(), 'folk').map(({ x }) => x)).toEqual([1]);
  });

  it('are on the floor that the player is on, where one lies over another', () => {
    const world = 'jewel-deeps';
    useRoad.setState({ folk: [{ x: 1, z: 2, region: world }, { x: 33, z: 4, region: world }] as never }); // (one of them has the hill over them)
    mountGround(world, plate(0, -4, 0, 50), plate(0, 10, 0, 20));
    const seen = (y: number) => { goByFloorOf(5, y, 5); return signs(marks({ destination: world }), 'folk').map(({ x }) => x); };
    expect([seen(10), seen(-4)]).toEqual([[1, 33], [1]]);
    unmountGround();
  });

  it('are those of the court who are there, by what one knows them by, and wherever they have gone', () => {
    const { king, john } = NPC_BY_ID, st = { destination: 'template-01', completedQuests: ['first_steps', 'cozy_beginnings', 'word_from_river', 'knights_arms', 'royal_summons'] };
    const by = (all: readonly MapMark[]) => pinned(all).filter(({ pin }) => pin === 'crown' || pin === 'people').map(({ pin, x, z }) => [pin, x, z]);
    const court = by(marks(st));
    expect(court).toContainEqual(['crown', king.x, king.z]);
    expect(court).toContainEqual(['people', john.x, john.z]);
    npcMobs.john = { x: john.x + 5, z: john.z };
    expect(by(marks())).toContainEqual(['people', john.x + 5, john.z]);
    worldEnv.time = NIGHT; // (the King holds court by day)
    expect(by(marks())).toEqual([['people', john.x + 5, john.z]]);
  });

  it('and their horse, where they have left it', () => {
    const horse = (all: readonly MapMark[]) => pinned(all).filter(({ pin }) => pin === 'horse').map(({ x }) => x), own = registerHorse('own', 'x', 12, 3);
    expect(horse(marks())).toEqual([]); // (it is still in its stall)
    own.out = true;
    expect([horse(marks()), horse(marks({ destination: 'template-01' }))]).toEqual([[12], []]);
    own.mounted = true;
    expect(horse(marks({ destination: null }))).toEqual([]);
  });
});

describe('foes', () => {
  it('are told by their sign, those of this world who are on their feet', () => {
    foe(5, 6);
    foe(7, 8).mob.state = 'dying';
    foe(1000, 1000, 'bandit', 'template-01');
    expect(signs(marks(), 'foe')).toEqual([{ x: 5, z: 6, as: 'foe', marked: 0, bead: undefined }]);
  });

  it('are told on the ring past the edge of the map: the nearest three, but nobody from too far off', () => {
    for (const x of [76, 81, 119, 100, 90, 121]) foe(x, 0);
    expect(beads(marks(), 'foe').map(({ x }) => x)).toEqual([81, 100, 90]);
    expect(beads(marks({}, { x: 0, z: 0, reach: 160 }), 'foe')).toEqual([]);
  });

  it('are nowhere on their way lost between the ring and the map', () => {
    const { mob } = foe(0, 0), told = (far: number) => { mob.x = far; return beads(marks(), 'foe').length > 0; };
    for (let far = 119; far > 0; far -= 0.5) expect([far, told(far)]).toEqual([far, far > ON_THE_MAP * 80]);
  });

  it('and whoever is marked is so from anywhere, as brightly as the mark still is', () => {
    const { id } = foe(300, 0);
    markFoes([{ id, far: 0 }], id);
    gameClock.advance(1);
    expect(signs(marks(), 'foe')).toEqual([{ x: 300, z: 0, as: 'foe', marked: 1, bead: 'foe' }]);
    gameClock.advance(13);
    expect(signs(marks(), 'foe')[0].marked).toBeCloseTo(0.4, 1);
    gameClock.advance(1.1);
    expect(signs(marks(), 'foe')).toEqual([{ x: 300, z: 0, as: 'foe', marked: 0, bead: undefined }]);
  });

  it('are nobody at a camp that lies hidden, until it is found, or they come for the player, or are marked by them', () => {
    const world = 'template-03', { x, z } = hideoutSpot(HIDEOUT_AT[world]), eye = { x: x + 90, z, reach: 80 };
    const [one, other] = [foe(x, z, 'bandit', world), foe(x + 4, z, 'captain', world)], stranger = foe(x + 60, z, 'bandit', world);
    stranger.who = { name: 'the highwayman' } as never; // (from the road, and none of theirs)
    const band = (scouted: boolean, strength = 2) => marks({ destination: world, hideouts: [{ destination: world, strength, scouted, burntUntil: 0, lastGrowthDay: 0 }] }, eye);
    const seen = (all: readonly MapMark[]) => [signs(all, 'foe').map((mark) => mark.x - x), beads(all, 'foe').map((mark) => mark.x - x)];
    expect(seen(band(false))).toEqual([[60], []]);
    expect(seen(band(true))).toEqual([[0, 4, 60], [0, 4]]);
    expect(seen(band(false, 0))).toEqual([[0, 4, 60], [0, 4]]); // (nobody hides there any more)
    one.mob.state = 'chase';
    expect(seen(band(false))).toEqual([[0, 60], [0]]);
    one.mob.state = 'wander';
    markFoes([{ id: other.id, far: 90 }], other.id);
    expect(seen(band(false))).toEqual([[60], []]); // (it takes a moment to run out to them)
    gameClock.advance(1);
    expect(seen(band(false))).toEqual([[4, 60], [4]]);
  });

  it('are the captains whose camp has been found, plain as long as one has only heard of them', () => {
    const world = 'template-03', { x, z } = hideoutSpot(HIDEOUT_AT[world]), camp = { destination: world, strength: 3, scouted: true, burntUntil: 0, lastGrowthDay: 0 };
    const skulls = (hideout: object, destination: string | null = world) => (
      marks({ destination, hideouts: [hideout] as never }).filter(({ as }) => typeof as === 'object' && 'pin' in as && as.pin === 'skull')
    );
    expect(skulls({ ...camp, scouted: false })).toEqual([]);
    expect(skulls(camp)).toEqual([{ x, z, as: { pin: 'skull', hostile: true }, plain: 0.55, called: { name: 'Captain Ulf Longtooth', of: 'person' } }]);
    expect(skulls({ ...camp, captain: { n: 0, rank: 1, deed: 'escaped' } })).toEqual([expect.objectContaining({ plain: 1 })]);
    expect([skulls(camp, 'template-04'), skulls(camp, null)]).toEqual([[], []]); // (not in another world, nor at home)
  });
});

describe('the ring', () => {
  it('has the way home, only at home, and every side that a raid comes from', () => {
    raidPlan.sides = [0, Math.PI / 2];
    const home = marks();
    expect(home[0]).toEqual({ x: SPAWN[0], z: SPAWN[2], bead: 'home' });
    expect(beads(home, 'raid')).toHaveLength(2);
    const away = marks({ destination: 'template-02' });
    expect([beads(away, 'home'), beads(away, 'raid')]).toEqual([[], []]);
  });

  it.each([[0, 0, 80], [0, 0, 160], [150, 0, 160], [-60, 190, 80]])('tells the sides of a raid by the compass, from wherever the player is: %s, %s, with %s metres on the map', (x, z, reach) => {
    raidPlan.sides = [0, Math.PI / 2]; // (the east, and the south)
    const sides = beads(marks({}, { x, z, reach }), 'raid').map((one) => [one.x - x, one.z - z]);
    expect(sides.map((way) => way.map((far) => Math.sign(Math.round(far)) || 0))).toEqual([[1, 0], [0, 1]]);
    for (const [east, south] of sides) expect(Math.hypot(east, south)).toBeGreaterThan(reach);
  });

  it('has where to go now, over all the rest', () => {
    const nodes = [node('tree', 30, 4), node('tree', 90, 0)]; // (the first quest asks for logs)
    foe(31, 4);
    expect(marks({ nodes }).at(-1)).toEqual({ x: 30, z: 4, as: 'goal', bead: 'goal' });
    expect(signs(marks({ nodes: [] }), 'goal')).toEqual([]);
  });
});
