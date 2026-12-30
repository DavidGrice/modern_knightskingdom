import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { arenaState, startArenaObjective } from '@/game/arena';
import { buildChallengeState } from '@/game/buildChallenge';
import { gameClock } from '@/game/clock';
import { CHALLENGE_DESTINATIONS } from '@/game/data/worlds';
import { QUESTS } from '@/game/data/quests';
import { dungeonState, type DungeonRoom } from '@/game/dungeon';
import { worldEnv } from '@/game/env';
import { useGameStore } from '@/game/store/gameStore';
import { shortOf, taskOf } from './taskWords';

const game = () => useGameStore.getState();
const task = () => taskOf(game());
const room = (of: Partial<DungeonRoom>) => ({ objective: 'combat', cleared: false, captiveFreed: false, surviveDeadline: 0, ...of }) as DungeonRoom;
const crypt = (...rooms: DungeonRoom[]) => { dungeonState.layout = { rooms } as never; };

beforeEach(() => {
  useGameStore.setState(useGameStore.getInitialState(), true);
  dungeonState.layout = null;
  Object.assign(arenaState, { active: false, env: null, kills: 0, objective: null });
  buildChallengeState.active = false;
});
afterEach(() => { dungeonState.layout = null; arenaState.active = false; });

describe('the quest', () => {
  it('is told by its name, with each thing to be done and how far that has got', () => {
    expect(task()).toEqual({ title: QUESTS[0].name, steps: [{ id: 'chop', words: 'Chop 5 wood logs', have: 0, need: 5 }] });
    useGameStore.setState({ questProgress: { [QUESTS[0].id]: { chop: 9 } } });
    expect(task()!.steps[0].have).toBe(5); // (more than enough is enough)
  });

  it('is told no more once they are all done', () => {
    useGameStore.setState({ completedQuests: QUESTS.map((q) => q.id) });
    expect(task()).toBeNull();
  });
});

describe('an errand', () => {
  const on = (npcId: string, questId: string, have: number) => (
    useGameStore.setState({ sideQuest: { npcId, questId, have }, trackedQuest: 'side', inventory: { wood: have, flowers: have, wheat: have } })
  );

  it('is told while it is the one they track, and by whom it was given', () => {
    on('queen', 'q_flowers', 1);
    expect(task()).toEqual({
      title: 'An errand for Queen Leonora',
      steps: [{ id: 'q_flowers', words: 'Chop trees to find 2 bundles of wildflowers for the court', have: 1, need: 2 }],
    });
    useGameStore.setState({ trackedQuest: 'main' });
    expect(task()!.title).toBe(QUESTS[0].name);
  });

  it('is told by itself when there is no quest left', () => {
    on('queen', 'q_flowers', 1);
    useGameStore.setState({ trackedQuest: 'main', completedQuests: QUESTS.map((q) => q.id) });
    expect(task()!.title).toBe('An errand for Queen Leonora');
  });

  it('gives way to the quest when they track an errand they no longer have', () => {
    useGameStore.setState({ trackedQuest: 'side', sideQuest: null });
    expect(task()!.title).toBe(QUESTS[0].name);
  });

  it('gathered in full, it still has to be taken to whoever gave it', () => {
    on('woodsmen', 'wm_haul', 99);
    const told = task()!;
    expect(told.title).toBe("An errand for the Woodsmen's Lodge");
    expect(told.steps.map(({ words, have, need }) => [words, have, need])).toEqual([
      ['Chop 10 logs for the Lodge', 10, 10], ["Take it to the Woodsmen's Lodge", 0, 1], // (more than enough is enough)
    ]);
  });

  it('a deed done still has to be told to whoever gave it', () => {
    on('woodsmen', 'wm_thin', 3);
    expect(task()!.steps.map(({ words }) => words)).toEqual(['Defeat 3 foes to make the woods safe', "Tell the Woodsmen's Lodge that it is done"]);
  });

  it('is as far as there is enough of it left to hand over', () => {
    on('woodsmen', 'wm_haul', 10);
    useGameStore.setState({ inventory: { wood: 4 } });
    expect(task()!.steps.map(({ have, need }) => [have, need])).toEqual([[4, 10]]);
  });

  it('of goods to be brought somewhere says where to from the first', () => {
    on('farmer_alric', 'al_haul_grain', 3);
    expect(task()!.steps.map(({ id, words }) => [id, words])).toEqual([
      ['al_haul_grain', expect.stringContaining('10 wheat')], ['carry', 'Carry it to the Old Ruins'],
    ]);
  });
});

describe('by night, whoever holds court by day', () => {
  const last = () => task()!.steps.at(-1)!.words, { time } = worldEnv;
  afterEach(() => { worldEnv.time = time; });

  it('is said to be there by day, and nobody else is', () => {
    const before = QUESTS.slice(0, QUESTS.findIndex(({ id }) => id === 'royal_summons')).map(({ id }) => id);
    const words = (changes: Partial<ReturnType<typeof game>>) => [0.45, 0.95].map((hour) => { worldEnv.time = hour; useGameStore.setState(changes); return last(); });
    expect(words({ completedQuests: before })).toEqual(['Talk to King Leo', 'Talk to King Leo, by day']);
    expect(words({ completedQuests: ['first_steps', 'cozy_beginnings'] })).toEqual(['Talk to John of Mayne', 'Talk to John of Mayne']);
    const errand = (npcId: string, questId: string, inventory = {}) => words({ sideQuest: { npcId, questId, have: 99 }, trackedQuest: 'side', inventory });
    expect(errand('queen', 'q_flowers', { flowers: 99 })).toEqual(['Take it to Queen Leonora', 'Take it to Queen Leonora, by day']);
    expect(errand('king', 'k_patrol')).toEqual(['Tell King Leo that it is done', 'Tell King Leo that it is done, by day']);
    expect(errand('woodsmen', 'wm_haul', { wood: 99 })).toEqual(["Take it to the Woodsmen's Lodge", "Take it to the Woodsmen's Lodge"]);
  });
});

describe('where there is something to do there and then, that is told instead', () => {
  it('in the Crypt: its chambers, and the captive who is to be led out', () => {
    crypt(room({ cleared: true }), room({ objective: 'escort' }), room({}));
    expect(task()).toEqual({ title: 'The Sealed Crypt', words: undefined, steps: [{ id: 'rooms', words: 'Clear its chambers', have: 1, need: 3 }] });
    crypt(room({ objective: 'escort', captiveFreed: true }));
    expect(task()!.words).toBe('Lead the prisoner to the entrance');
    crypt(room({ objective: 'escort', captiveFreed: true, cleared: true }));
    expect(task()!.words).toBeUndefined();
  });

  it('in the Crypt also the rose in its floor, until whoever is to draw it for the Queen has done so', () => {
    const rose = (have: number) => { useGameStore.setState({ sideQuest: { npcId: 'queen', questId: 'q_rose', have } }); return task()!.steps.slice(1); };
    crypt(room({}), room({ isBoss: true }));
    expect(rose(0)).toEqual([{ id: 'rose', words: 'Draw the rose in the floor of the last one', have: 0, need: 1 }]);
    expect(rose(1)).toEqual([]);
  });

  it('in the Arena: the foes up to the next reward, and what is to be had for being quick', () => {
    Object.assign(arenaState, { active: true, env: 'snow', kills: 12 });
    expect(task()).toEqual({ title: 'The Frozen Ring', words: undefined, steps: [{ id: 'foes', words: 'Defeat your foes', have: 12, need: 50 }] });
    arenaState.kills = 50; // (had: on to the one after it)
    expect(task()!.steps[0].need).toBe(100);
    arenaState.kills = 12;
    startArenaObjective();
    arenaState.kills = 15;
    gameClock.advance(4.5);
    expect(task()!.steps[1]).toEqual({ id: 'bonus', words: 'A bonus, if you are quick: 26 seconds left', have: 3, need: 10 });
  });

  it('in the Arena past its last reward: how many it has been', () => {
    Object.assign(arenaState, { active: true, env: 'lava', kills: 731 });
    expect(task()).toEqual({ title: 'The Burning Ring', words: '731 foes defeated', steps: [] });
  });

  it('at a challenge ground: what Richard asks for; nothing while its trial runs, which is told at the top', () => {
    const ground = CHALLENGE_DESTINATIONS[0].id;
    useGameStore.setState({ destination: ground, campaign: { [ground]: 0 } });
    expect(task()).toEqual({ title: 'Challenge I', words: expect.any(String), steps: [] });
    buildChallengeState.active = true;
    expect(task()).toBeNull();
  });
});

describe('the least of it, for a small window', () => {
  const step = (id: string, have: number) => ({ id, words: id, have, need: 2 });

  it('is the first thing still to be done', () => {
    expect(shortOf({ title: 'a', steps: [step('b', 2), step('c', 0), step('d', 1)] })).toEqual({ title: 'a', steps: [step('c', 0)] });
    expect(shortOf({ title: 'a', steps: [step('b', 2)] })).toEqual({ title: 'a', steps: [] });
  });

  it('or the words about it', () => {
    expect(shortOf({ title: 'a', words: 'b', steps: [step('c', 0)] })).toEqual({ title: 'a', words: 'b', steps: [] });
  });
});
