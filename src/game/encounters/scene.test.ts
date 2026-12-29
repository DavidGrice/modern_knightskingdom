// What becomes of a meeting: what changes hands, what one can win back, and that nothing of the player's is ever just gone.
import { beforeEach, describe, expect, it } from 'vitest';
import { combatState, foeName, useEnemyStore } from '@/game/combat';
import { answer, fellThemAll, goesOn, goTo, meet, onTheWay, talk } from '@/testing/road';
import { game } from '@/testing/session';
import { newRoute } from '../enemyAi/frame';
import { breaksAndRuns } from '../enemyAi/movement';
import { worldEnv } from '../env';
import { raidHaul } from '../plunder';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import { DECK } from './deck';
import { demandOf } from './deck/robbers';
import { stepFolk, stepThing, useRoad } from './folk';
import { roadNow } from './now';
import { weight } from './picker';
import type { Scene } from './scene';
import { closeTalk, openTalk } from './talk';
import type { Berth } from './types';
import { bearing } from './ways';

const walk = (dt: number) => { useRoad.getState().folk.forEach((f) => stepFolk(f, dt)); useRoad.getState().things.forEach(stepThing); };
const on = (scene: Scene, seconds: number) => goesOn(scene, seconds, walk);
const gold = () => game().inventory.gold ?? 0;
const foes = () => useEnemyStore.getState().enemies.filter((e) => e.mob.state !== 'dying');
const notices = () => game().notifications.map((n) => n.text).join('\n');
const DEMAND = demandOf(100);

let at: Berth;
/** a meeting the player has come up to, on until somebody speaks */
function upTo(id: string, seed = 1, spot = at): Scene {
  const scene = meet(id, spot, seed);
  goTo({ x: at.x - at.along.x * 4, z: at.z - at.along.z * 4 }, at);
  for (let i = 0; i < 30 && !talk(); i++) on(scene, 0.5);
  return scene;
}
const say = (scene: Scene) => [...scene.folk].find((f) => f.offers)!.offers!.take();

beforeEach(() => { at = onTheWay({ gold: 100 }); });

it('a meeting is not spoken with while the player talks to somebody else, such as one of their own people', () => {
  const scene = upTo('highwayman');
  expect(scene.talking).toBe(true);
  closeTalk();
  expect(scene.talking).toBe(false);
  openTalk({ id: 'v1', name: 'Wat', what: 'a miner', look: [...scene.folk][0].look }, { a: () => ({ words: 'Good day.', choices: [] }) }, 'a');
  expect([!!talk(), scene.talking]).toEqual([true, false]);
  closeTalk();
});

describe('a hold-up', () => {
  it('comes with a question, not a blow, and only once one is near', () => {
    const scene = meet('highwayman', at);
    on(scene, 10);
    expect([talk(), foes().length]).toEqual([null, 0]);
    goTo({ x: at.x - at.along.x * 12, z: at.z - at.along.z * 12 }, at);
    on(scene, 12);
    expect(talk()!.words).toContain(`${DEMAND} gold`);
    expect([gold(), foes().length, game().road.met.highwayman.times, game().road.calm]).toEqual([100, 0, 1, 0]);
  });

  it('paid, takes what was asked and goes; what gets away is in the ledger the bands pay back from', () => {
    const scene = upTo('highwayman');
    answer('Hand over');
    expect([gold(), game().plunder.gold ?? 0]).toEqual([100 - DEMAND, 0]);
    goTo({ x: 0, z: 30 }, { x: 0, z: 0 });
    expect(on(scene, 120)).toBe(false);
    scene.drop();
    expect([foes().length, useRoad.getState().folk.length, game().plunder.gold]).toEqual([0, 0, DEMAND]);
  });

  it('paid and then struck at, gives all of it back with the one who falls', () => {
    const scene = upTo('highwayman');
    answer('Hand over');
    combatState.attackAt += 1000;
    const [boss] = scene.folk;
    playerState.yaw = Math.atan2(playerState.x - boss.x, playerState.z - boss.z);
    on(scene, 0.5);
    expect(foes().length).toBeGreaterThan(0);
    expect(foes()[0].carried).toEqual({ gold: DEMAND });
    fellThemAll();
    on(scene, 1);
    scene.drop();
    expect(gold()).toBeGreaterThanOrEqual(100);
    expect(game().plunder.gold ?? 0).toBe(0);
  });

  it('refused, is a fight with those who stood there, as they looked and with what they held', () => {
    const scene = upTo('highwayman', 4), looks = [...scene.folk].map((f) => [f.name, f.look, f.arms]);
    answer('Draw');
    expect([talk(), scene.folk.size, foes().length]).toEqual([null, 0, looks.length]);
    expect(foes().map(({ who }) => [who!.name, who!.look, who!.arms])).toEqual(looks);
    expect(foes().every((e) => !e.raid)).toBe(true);
    fellThemAll();
    expect(on(scene, 1) && scene.fighting).toBe(false);
    expect(gold()).toBeGreaterThanOrEqual(100);
  });

  it('left without an answer, waits a little and then no longer', () => {
    const scene = upTo('highwayman');
    talk()!.leave();
    on(scene, 4);
    expect(foes().length).toBe(0);
    on(scene, 6);
    expect(foes().length).toBeGreaterThan(0);
  });

  it('run away from, is after the player only for so long', () => {
    const scene = meet('highwayman', at);
    goTo({ x: at.x - at.along.x * 15, z: at.z - at.along.z * 15 }, at);
    on(scene, 1);
    goTo({ x: 0, z: 30 }, { x: 0, z: 0 });
    on(scene, 40);
    expect([talk(), foes().length, gold()]).toEqual([null, 0, 100]);
  });

  it('outrun, gives it up some time after it has lost sight of the player, and is not in the way of the next', () => {
    const scene = upTo('highwayman');
    talk()!.leave();
    goTo({ x: at.x - at.along.x * 60, z: at.z - at.along.z * 60 }, { x: at.x - at.along.x * 90, z: at.z - at.along.z * 90 });
    on(scene, 10);
    expect(foes().length).toBeGreaterThan(0);
    expect(on(scene, 60)).toBe(false);
    expect([foes().length, gold()]).toEqual([0, 100]);
  });

  it('does not give it up while the player is near, nor before their eyes', () => {
    const scene = upTo('highwayman');
    answer('Draw');
    expect(on(scene, 200)).toBe(true);
    expect(foes().length).toBeGreaterThan(0);
    goTo({ x: at.x - at.along.x * 40, z: at.z - at.along.z * 40 }, at);
    on(scene, 100);
    expect(foes().length).toBeGreaterThan(0);
  });

  it('is told of as what it is when one of them loses heart', () => {
    upTo('highwayman');
    answer('Draw');
    const [boss] = foes();
    boss.hp = 1;
    breaksAndRuns(boss, newRoute(boss), game());
    expect(notices()).toContain(`${foeName(boss)} gives up and runs away!`);
    expect(notices()).not.toContain('bandit');
  });

  it('that fells the player costs the purse what was asked, and that is in the ledger too', () => {
    const scene = upTo('highwayman');
    answer('Draw');
    scene.playerFell();
    expect([gold(), game().plunder.gold]).toEqual([100 - DEMAND, DEMAND]);
  });

  it('takes nothing from a player felled by something else, before the fight or after it', () => {
    const scene = upTo('highwayman');
    scene.playerFell();
    answer('Draw');
    fellThemAll();
    on(scene, 1);
    const left = gold();
    scene.playerFell();
    expect([left >= 100, gold() - left, game().plunder.gold ?? 0]).toEqual([true, 0, 0]);
  });

  it('names its sum when it is asked for, and has nothing to say to an empty purse', () => {
    const scene = meet('highwayman', at);
    game().addItems({ gold: 100 }, 'grant');
    goTo({ x: at.x - at.along.x * 4, z: at.z - at.along.z * 4 }, at);
    for (let i = 0; i < 30 && !talk(); i++) on(scene, 0.5);
    expect(talk()!.words).toContain(`${demandOf(200)} gold`);
    scene.drop();
    game().addItems({ gold: -gold() }, 'grant');
    upTo('highwayman');
    expect([talk(), foes().length, game().plunder.gold ?? 0]).toEqual([null, 0, 0]);
  });

  it('by one alone is by one alone, whatever is said', () => {
    // (a beginner is held up by nobody else)
    const heard = new Set<string>();
    for (let seed = 1; seed <= 24; seed++) {
      at = onTheWay({ gold: 100, bread: 1 });
      const scene = upTo('highwayman', seed);
      expect(scene.folk.size).toBe(1);
      heard.add(talk()!.words);
      answer('Let us talk');
      heard.add(talk()!.words);
      answer(seed % 2 ? 'You look hungry' : 'Take 10 gold');
      if (talk()) heard.add(talk()!.words);
      talk()?.leave();
      scene.drop();
    }
    game().notifications.forEach(({ text }) => heard.add(text));
    expect(heard.size).toBeGreaterThan(6);
    expect([...heard].filter((words) => /\b(we|us|our)\b/i.test(words))).toEqual([]);
  });

  it('asks a share of what one has, in reason', () => {
    expect([5, 20, 100, 1000].map((has) => demandOf(has))).toEqual([5, 5, 20, 60]);
    expect(demandOf(3)).toBe(3);
  });
});

describe('a cutpurse', () => {
  const robbed = () => {
    const scene = meet('cutpurse', at);
    goTo({ x: at.x - at.along.x * 6, z: at.z - at.along.z * 6 }, at);
    for (let i = 0; i < 40 && !foes().length; i++) on(scene, 0.25);
    return scene;
  };

  it('felled while nobody looks has not got away', () => {
    const scene = robbed();
    fellThemAll();
    useEnemyStore.getState().clear();
    on(scene, 0.25);
    expect([gold() >= 100, game().plunder.gold ?? 0]).toEqual([true, 0]);
    expect(notices()).not.toContain('got away');
    expect(raidHaul.recovered).toEqual({});
  });

  it('has the purse on them, and runs', () => {
    robbed();
    const [thief] = foes();
    expect(thief.mob.fleeing).toBe(true);
    expect(gold() + thief.carried!.gold!).toBe(100);
    fellThemAll();
    expect(gold()).toBeGreaterThanOrEqual(100);
  });

  it('gone, is told of, and in the ledger', () => {
    const scene = robbed();
    on(scene, 0.25);
    const took = foes()[0].carried!.gold!;
    useEnemyStore.getState().remove(foes()[0].id);
    on(scene, 0.25);
    expect(game().plunder.gold).toBe(took);
    expect(notices()).toContain(`got away with ${took} gold`);
  });

  it('has no use for an empty purse', () => {
    const scene = meet('cutpurse', at);
    game().addItems({ gold: -100 }, 'grant');
    goTo({ x: at.x - at.along.x * 6, z: at.z - at.along.z * 6 }, at);
    on(scene, 15);
    expect([foes().length, notices(), game().road.notes.robbed]).toEqual([0, '', undefined]);
  });

  it('leaves a rider alone', () => {
    const scene = meet('cutpurse', at);
    goTo({ x: at.x - at.along.x * 6, z: at.z - at.along.z * 6 }, at);
    playerState.riding = true;
    on(scene, 15);
    expect([foes().length, gold()]).toEqual([0, 100]);
  });
});

describe('somebody who is being robbed', () => {
  it('is free once the robbers have fallen, and thankful', () => {
    const scene = meet('victim', at), held = [...scene.folk].find((f) => f.held)!;
    goTo({ x: at.x - at.along.x * 10, z: at.z - at.along.z * 10 }, at);
    on(scene, 1);
    expect([held.held, foes().length]).toEqual(['handsUp', 0]);
    goTo({ x: held.x - 2, z: held.z }, held);
    on(scene, 0.5);
    expect(foes().length).toBeGreaterThan(0);
    fellThemAll();
    on(scene, 0.5);
    expect(held.held).toBeUndefined();
    const before = gold();
    held.offers!.take();
    answer('Take the');
    expect(gold()).toBeGreaterThan(before);
  });
});

describe('nobody waits for ever', () => {
  const FAR = { x: 0, z: 0 };
  it.each(['carter', 'strongbox', 'victim', 'escort', 'pilgrim', 'minstrel', 'peddler', 'campfire'])('%s: gone some minutes after the player has', (id) => {
    const scene = meet(id, at);
    goTo(FAR, { x: 0, z: -1 });
    expect(on(scene, 200)).toBe(true); // (one can fetch two planks and come back)
    expect(on(scene, 400)).toBe(false);
    scene.drop();
    expect([useRoad.getState().folk, useRoad.getState().things]).toEqual([[], []]);
  });

  it('but as long as the player is there', () => {
    const scene = meet('carter', at);
    goTo({ x: at.x - at.along.x * 15, z: at.z - at.along.z * 15 }, at);
    on(scene, 400);
    expect([...scene.folk].some((f) => f.offers)).toBe(true);
  });

  it('nor for days because the player keeps coming by without a word', () => {
    const scene = meet('escort', at);
    goTo({ x: at.x - at.along.x * 15, z: at.z - at.along.z * 15 }, at);
    expect(on(scene, 560)).toBe(true);
    expect([...scene.folk][0].offers).toBeDefined();
    on(scene, 60);
    expect([...scene.folk].some((f) => f.offers)).toBe(false);
  });

  it('a camp is broken up in the morning, and wares are packed at nightfall', () => {
    for (const [id, night] of [['campfire', 0], ['peddler', 1]] as const) {
      const scene = meet(id, at);
      goTo({ x: at.x - at.along.x * 15, z: at.z - at.along.z * 15 }, at);
      on(scene, 5);
      expect([...scene.folk].some((f) => f.offers), id).toBe(true);
      worldEnv.night = night;
      on(scene, 5);
      expect([...scene.folk].some((f) => f.offers), id).toBe(false);
      scene.drop();
    }
  });

  it('a patrol to whom nobody has anything to say marches on', () => {
    const scene = meet('patrol', at);
    goTo({ x: at.x - at.along.x * 7, z: at.z - at.along.z * 7 }, at);
    on(scene, 8);
    const [f] = scene.folk, stood = { x: f.x, z: f.z };
    expect(f.doing.do).toBe('stand');
    on(scene, 14);
    expect(Math.hypot(f.x - stood.x, f.z - stood.z)).toBeGreaterThan(3);
  });
});

describe('what robbers walk off with', () => {
  it('is also the wood for a pole that was never broken', () => {
    game().addItems({ plank: 2 }, 'grant');
    const scene = meet('falseCarter', at);
    goTo({ x: at.x - at.along.x * 4, z: at.z - at.along.z * 4 }, at);
    [...scene.folk][0].offers!.take();
    answer('Mend it');
    answer('About what');
    for (let i = 0; i < 40 && !talk(); i++) on(scene, 0.25);
    expect([...scene.folk][0]).toMatchObject({ arms: { weapon: 'sword' }, doing: { do: 'stand', clip: undefined } });
    answer('Draw');
    expect([game().inventory.plank ?? 0, foes()[0].carried]).toEqual([0, { plank: 2 }]);
    fellThemAll();
    expect(game().inventory.plank).toBeGreaterThanOrEqual(2);
  });
});

describe('those one can help', () => {
  it('a carter’s pole takes two planks, and is paid for once', () => {
    game().addItems({ plank: 3 }, 'grant');
    const scene = meet('carter', at);
    say(scene);
    answer('Mend it');
    answer('Thank you');
    expect([game().inventory.plank, gold(), talk()]).toEqual([1, 126, null]);
    expect([...scene.folk].some((f) => f.offers)).toBe(false);
  });

  it('is paid for, and learned from once, also by whom it makes a knight there and then', () => {
    game().addItems({ plank: 2 }, 'grant');
    const near = 50 * 16 * 16 - 1;
    useGameStore.setState({ xp: { ...game().xp, building: near }, completedQuests: ['knights_arms'] });
    say(meet('carter', at));
    answer('Mend it');
    answer('Thank you');
    expect([gold() >= 126, talk(), game().panel]).toEqual([true, null, 'none']);
    expect(game().destination).not.toBeNull(); // (before the King)
    expect(game().xp.building - near).toBe(34); // (12, times what level 15 makes of it, once)
  });

  it('whoever was fed comes back days later, the same one, and is then even', () => {
    game().addItems({ bread: 1 }, 'grant');
    const scene = meet('hungry', at), { name, look } = [...scene.folk][0];
    say(scene);
    answer('Give your loaf');
    talk()!.leave();
    expect([game().inventory.bread ?? 0, game().road.notes.fed]).toEqual([0, 5]);
    scene.drop();
    const again = meet('grateful', at, 9), [back] = again.folk;
    expect([back.name, back.look]).toEqual([name, look]);
    say(again);
    answer('Thank you');
    expect([gold(), game().inventory.iron_bar, game().road.notes.fed]).toEqual([120, 3, undefined]);
  });

  it('a strongbox has fallen off some way from whoever looks for it, and one can tell them where only after one has seen it', () => {
    for (let seed = 1; seed < 12; seed++) {
      const scene = meet('strongbox', at, seed), [chest] = scene.things, [owner] = scene.folk;
      expect(Math.hypot(owner.x - chest.x, owner.z - chest.z)).toBeGreaterThanOrEqual(10);
      scene.drop();
    }
    const scene = meet('strongbox', at), [chest] = scene.things, [owner] = scene.folk;
    goTo({ x: owner.x + 2, z: owner.z }, owner);
    on(scene, 0.5);
    say(scene);
    expect(talk()!.choices.map((c) => c.words)).toEqual(['I will keep an eye open.']);
    talk()!.leave();
    chest.offers!.take();
    answer('Look for');
    expect(notices()).toContain(`to the ${bearing(chest, owner)}.`);
    goTo({ x: chest.x + 1, z: chest.z }, chest);
    on(scene, 0.5);
    say(scene);
    expect(talk()!.choices.length).toBe(2);
    talk()!.leave();
    // (and nobody opens it any more once its owner has given it up)
    scene.end();
    expect(chest.offers).toBeUndefined();
  });

  it('a strongbox can be taken, and still be given back', () => {
    const scene = meet('strongbox', at), [chest] = scene.things;
    chest.offers!.take();
    answer('Take the');
    expect(scene.things.size).toBe(0);
    const had = gold();
    expect(had).toBeGreaterThan(100);
    say(scene);
    answer('I have it');
    answer('Mend');
    expect([gold(), game().road.notes.honest]).toEqual([100, 5]);
  });

  it('a settler moves in where there is a bed, and walks there from where they stood', () => {
    const bed = { id: 'b1', type: 'bed', x: 10, z: 10, rot: 0, built: 1 };
    at = onTheWay({}, { buildings: [bed] } as never);
    const scene = meet('settler', at), [f] = scene.folk, before = game().villagers.length;
    say(scene);
    answer('There is a bed');
    expect(game().villagers.length).toBe(before + 1);
    expect(game().villagers.at(-1)!.name).toBe(f.name);
    expect(useRoad.getState().folk).toEqual([]);
    say(meet('settler', at, 2));
    answer('There is a bed');
    expect(talk()!.words).toContain('All the beds are taken');
    expect(game().villagers.length).toBe(before + 1);
  });

  it('whoever wants company walks a good way, as long as one keeps up, and pays at the end', () => {
    // (at the end of the road it goes on into the open; and nobody lies in wait for a player whom nobody robs yet)
    const end = at.onward.at(-1)!, atTheEnd = { ...at, x: end.x - at.along.x * 3, z: end.z - at.along.z * 3, onward: [end], back: [{ x: at.x, z: at.z }] };
    for (const berth of [at, atTheEnd]) {
      game().addItems({ gold: 100 - gold() }, 'grant');
      const scene = meet('escort', berth, 3), [f] = scene.folk, from = { x: f.x, z: f.z };
      say(scene);
      answer('I will walk');
      let paid = false;
      for (let i = 0; i < 900 && !paid && !foes().length; i++) {
        goTo({ x: f.x - 2, z: f.z }, f);
        on(scene, 0.25);
        if (f.offers) { f.offers.take(); talk()!.leave(); paid = true; }
      }
      expect([paid, foes().length, gold() > 100]).toEqual([true, 0, true]);
      expect(Math.hypot(f.x - from.x, f.z - from.z)).toBeGreaterThan(60);
      scene.drop();
    }
  });

  it('robbers who know the player’s face let go of whomever they hold, also if one says no more', () => {
    onTheWay({ gold: 100 }, { xp: { ...game().xp, combat: 1e6 }, completedQuests: ['knights_arms', 'paladins_keep'] });
    const scene = meet('victim', at), held = [...scene.folk].find((f) => f.held)!, robber = [...scene.folk].find((f) => f !== held)!;
    expect(scene.now.rank).toBeGreaterThanOrEqual(4);
    robber.offers!.take();
    answer('Let go');
    expect(talk()!.words).toContain('I know that face');
    talk()!.leave();
    expect([held.held, held.what, held.offers?.label, robber.offers]).toEqual([undefined, 'free again', `Talk to ${held.name}`, undefined]);
  });
});

describe('the Magpie', () => {
  it('missed on the way is not met: she is there again another day', () => {
    const scene = meet('magpieFirst', at);
    goTo({ x: at.x - at.along.x * 12, z: at.z - at.along.z * 12 }, at);
    on(scene, 2);
    goTo({ x: 0, z: 30 }, { x: 0, z: 0 });
    on(scene, 60);
    expect([game().road.met.magpieFirst.times, game().road.notes.magpie]).toEqual([1, undefined]);
    const first = DECK.find((m) => m.id === 'magpieFirst')!;
    expect(weight(first, { ...roadNow(), day: 6, rank: 1, road: { ...game().road, met: { ...game().road.met, pilgrim: { times: 3, day: 1 } }, calm: 1 } })).toBeGreaterThan(0);
  });

  it('takes a true third of a small purse, and the sergeant hears of it also if she took it from somebody she had felled', () => {
    game().addItems({ gold: -88 }, 'grant');
    const scene = upTo('magpieFirst');
    expect(talk()!.words).toContain('That makes 4 gold');
    answer('And if I say no');
    answer('Then draw');
    scene.playerFell();
    expect([gold(), game().road.notes.robbed]).toEqual([8, 5]);
  });

  it('takes a third of much no more than she can carry, and says so', () => {
    game().addItems({ gold: 500 }, 'grant');
    upTo('magpieFirst');
    expect(talk()!.words).toContain('90 gold');
    answer('90 gold, then');
    expect(gold()).toBe(510);
  });

  it('takes a third, is freed of worse people, and stays a friend', () => {
    let scene = upTo('magpieFirst');
    answer('A third, then');
    expect([gold(), game().road.notes.magpie]).toEqual([67, 5]);
    scene.drop();
    expect(game().plunder.gold).toBe(33);

    scene = meet('magpieHeld', at);
    const held = [...scene.folk].find((f) => f.held)!;
    goTo({ x: held.x - 2, z: held.z }, held);
    on(scene, 0.5);
    fellThemAll();
    on(scene, 0.5);
    held.offers!.take();
    answer('Give it back');
    answer('So I am told');
    expect(game().road.notes.magpieSaved).toBe(5);
    scene.drop();

    scene = meet('magpieLast', at);
    say(scene);
    answer('Watch over this road');
    expect(game().road.notes).toMatchObject({ magpieFriend: 5, kind: 5 });
    scene.drop();

    // whoever robs the player from then on has heard of it
    scene = upTo('highwayman');
    answer('Let us talk');
    answer('The Magpie is a friend');
    expect([talk(), foes().length]).toEqual([null, 0]);
  });

  it('cannot be handed to the crown by somebody who has sworn to the Bull', () => {
    useGameStore.setState({ alliance: 'cedric' });
    say(meet('magpieLast', at));
    expect(talk()!.choices.some((c) => c.words.includes('gives herself up'))).toBe(false);
  });

  it('can be handed to the crown, for a price', () => {
    say(meet('magpieLast', at));
    answer('A person gives herself up');
    answer('Take her');
    expect([gold(), game().road.notes.magpieTaken]).toEqual([180, 5]);
  });
});
