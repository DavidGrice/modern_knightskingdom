// What one's own people say is so, is the same all day, and tells the player what they could do for them.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { HAPPENINGS } from './data/happenings';
import { JOBS } from './data/villagers';
import { TOPICS, type Life, type Saying } from './data/villageTalk';
import { inTalk, useRoad } from './encounters/folk';
import { nameOfWorld } from './encounters/ways';
import { registerDefender, resetDefenders } from './defenders';
import { worldEnv } from './env';
import { setFeast, type Feast } from './feast/now';
import { registerMajorEvent } from './majorEvents';
import { settlementRaidState } from './settlementRaid';
import { useGameStore } from './store/gameStore';
import type { Happening, HappeningKind, PlacedBuilding, Villager } from './types';
import { hasTime, lifeOf, stepVillageTalk, talkTo, whatIs, wordsOf } from './villageTalk';
import { seatOf } from './seats';
import { registerVillagerMob, villagerMobs } from './villagerMobs';
import { clearWorkSignal, FEAST, setWorkSignal } from './workSignal';

const WAT: Villager = { id: 'v1', name: 'Wat', job: 'lumberjack' }, EDDA: Villager = { id: 'v2', name: 'Edda', job: 'farmer' };
const SETTLEMENT = 'template-04', TILDA: Villager = { id: 's1', name: 'Tilda', job: 'miner', world: SETTLEMENT };
const piece = (id: string, type: string, more: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type, x: 30, z: 30, rot: 0, built: 1, ...more });
const node = (id: string, kind: 'rock' | 'tree', world?: string) => ({ id, kind, world, x: 0, z: 0, scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null });
const happened = (kind: HappeningKind, day: number, name?: string): Happening => ({ kind, day, name });
const says = (who: Villager) => wordsOf(who).map((s) => s.says);
/** whoever has this trade at a homestead with these pieces */
const as = (job: Villager['job'], buildings: PlacedBuilding[] = [], more: Partial<Villager> = {}): Villager => {
  const who = { ...WAT, job, ...more };
  useGameStore.setState({ villagers: [who, EDDA], buildings });
  return who;
};
let raid = false;
registerMajorEvent('raid', () => raid);

beforeEach(() => {
  raid = false;
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [], villagers: [WAT, EDDA, TILDA] });
  Object.assign(worldEnv, { time: 0.5, night: 0, rain: 0, mist: 0, dayCount: 9 });
  return () => { vi.restoreAllMocks(); resetDefenders(new Set()); for (const id in villagerMobs) delete villagerMobs[id]; };
});

describe('every word of it', () => {
  const LIFE: Life = { who: WAT, friend: EDDA, ruin: 'the Castle Wall', sleeps: null, supper: null, seat: false, has: () => true, toBuild: true, finds: true, season: 0, rain: 0, mist: 0, indoors: false, tavern: null, feast: null, hour: 'day' };
  const trades = JOBS.flatMap(({ id: job }) => [{ job }, { job, loadout: 'bow' as const }]);
  const lives: Life[] = trades.flatMap((trade) => [true, false].flatMap((has) => [0, 1, 2, 3].flatMap((season) => [0, 1].flatMap((rain) => (
    (['hut', 'bed', 'none', null] as const).flatMap((sleeps) => (['day', 'evening', 'night'] as const).map((hour): Life => (
      { ...LIFE, who: { ...WAT, ...trade }, has: () => has, supper: has ? 'fed' : 'wanting', seat: season > 1, toBuild: has, finds: has, season, rain, mist: 1 - rain, indoors: !has, tavern: has ? 'there' : 'in', feast: has ? 'missed' : 'on', sleeps, hour }
    )))
  )))));
  const h: Happening = { kind: 'fell', day: 1, name: 'the Reed Wolves', count: 3 };
  const news = Object.values(HAPPENINGS).flatMap(({ village, self, guard }) => [...village, ...(self ? [self] : []), ...(guard ? [guard] : [])]).flatMap((tell) => [tell(h), tell({ ...h, name: undefined, count: undefined })]);
  const all = new Map([...lives.flatMap((l) => Object.values(TOPICS).flatMap((tell) => tell(l))), ...news].map((s) => [s.says, s]));

  it('is whole sentences, short enough for the window, with an answer to it and something said to that', () => {
    expect(all.size).toBeGreaterThan(60);
    for (const s of all.values()) {
      for (const words of [s.says, s.answer!.words, s.answer!.back]) {
        expect(words).toMatch(/^[A-Z][^]*[.!?]$/);
        expect(words.length, words).toBeLessThan(150);
        expect(words).not.toMatch(/undefined|null|\bthe the\b/);
      }
      expect(s.answer!.words.length, s.answer!.words).toBeLessThan(45);
    }
  });

  it('has something for every trade, and for whoever has none', () => {
    for (const l of lives) expect(TOPICS.trade(l).length, l.who.job).toBeGreaterThan(0);
  });
});

describe('only what is so is said', () => {
  const LIFE: Life = { who: WAT, friend: null, ruin: null, sleeps: null, supper: null, seat: false, has: () => false, toBuild: false, finds: true, season: 1, rain: 0, mist: 0, indoors: false, tavern: null, feast: null, hour: 'day' };
  const of = (topic: string, life: Partial<Life>) => TOPICS[topic]({ ...LIFE, ...life }).map((s) => s.says).join(' ');
  const builder = { ...WAT, job: 'builder' as const }, guard = { ...WAT, job: 'defender' as const }, fire = (type: string) => type === 'campfire';
  it.each<[string, string, Partial<Life>, RegExp]>([
    ['rain, on whoever is out in it', 'weather', { rain: 1 }, /^The rain tells/],
    ['...and on whoever has a roof', 'weather', { rain: 1, indoors: true }, /^I will stay in here/],
    ['snow', 'weather', { rain: 1, season: 3 }, /^It snows/],
    ['mist', 'weather', { mist: 1 }, /^In this mist/],
    ['a fair day', 'weather', {}, /^The days are long/],
    ['a night has no weather', 'weather', { hour: 'night' }, /^$/],
    ['the evening, by a fire', 'evening', { hour: 'evening', has: fire }, /best hour/],
    ['...without one', 'evening', { hour: 'evening' }, /^$/],
    ['...in the rain', 'evening', { hour: 'evening', has: fire, rain: 1 }, /^$/],
    ['...for a guard, who is on watch', 'evening', { hour: 'evening', has: fire, who: guard }, /^$/],
    ['...or with a tavern, which is where they go', 'evening', { hour: 'evening', has: fire, tavern: 'there' }, /^$/],
    ['...and in there, whatever the weather', 'evening', { hour: 'evening', tavern: 'in', indoors: true, rain: 1 }, /The door is shut, the fire is lit/],
    ['...but not out of the rain by day', 'evening', { tavern: 'in', indoors: true, rain: 1 }, /^$/],
    ['the tavern, by day', 'tavern', { tavern: 'there' }, /^In the evening we all go to the tavern/],
    ['...and by night, or without one', 'tavern', { hour: 'night' }, /^$/],
    ['a trade that finds nothing to work at', 'trade', { finds: false }, /^I am a lumberjack, and there is no tree/],
    ['work for a builder', 'trade', { who: builder, toBuild: true }, /^There is something to build/],
    ['...and none', 'trade', { who: builder }, /^I have no work/],
    ['a ruin', 'ruin', { ruin: 'the Castle Wall' }, /the Castle Wall/],
    ['...and none', 'ruin', {}, /^$/],
    ['nobody else about', 'friend', {}, /^$/],
    ['a bed that is not theirs yet', 'sleep', {}, /^$/],
    ['a supper, and no seat for them', 'table', { supper: 'fed' }, /^Supper is good here. It would be better/],
    ['...with one', 'table', { supper: 'fed', seat: true }, /^There is a seat for me/],
    ['...and no supper', 'table', { seat: true }, /^$/],
    ['a feast that is on', 'feast', { feast: 'on' }, /I am staying for the song/],
    ['...one that is long ago', 'feast', { feast: 'missed', supper: 'fed' }, /^Do you know what this place needs\? A feast/],
    ['...but not by whoever has no supper either', 'feast', { feast: 'missed', supper: 'wanting' }, /^$/],
    ['...and none', 'feast', {}, /^$/],
  ])('%s', (_, topic, life, words) => { expect(of(topic, life)).toMatch(words); });
});

describe('what somebody speaks of', () => {
  it('is the same all day, and something else another day', () => {
    const today = says(WAT);
    worldEnv.time = 0.7;
    expect(says(WAT)).toEqual(today);
    const days = [10, 11, 12, 13].map((day) => { worldEnv.dayCount = day; return says(WAT).join(); });
    expect(new Set(days).size).toBeGreaterThan(2);
  });

  it('is the news first, for three days, and only for those whom it happened to', () => {
    useGameStore.setState({ chronicle: [happened('dragonLeft', 6), happened('raidLost', 8, 'the Reed Wolves')] });
    const told = (who: Villager) => HAPPENINGS.raidLost.village.map((tell) => tell(game().chronicle[1]).says).includes(says(who)[0]);
    expect([WAT, EDDA, TILDA].map(told)).toEqual([true, true, false]);
    worldEnv.dayCount = 11;
    expect(told(WAT)).toBe(true);
    worldEnv.dayCount = 12;
    expect(told(WAT)).toBe(false);
  });

  it('of a settlement: those who live there tell of it as theirs, and the others as they have heard it', () => {
    const lost = happened('settlementLost', 9, nameOfWorld(SETTLEMENT)), { village, road } = HAPPENINGS.settlementLost;
    useGameStore.setState({ chronicle: [lost] });
    expect(says(TILDA)[0]).toBe(village[0](lost).says);
    expect(wordsOf(WAT)[0]).toEqual({ says: road!(lost) });
    expect(says({ ...TILDA, world: 'template-01' })[0]).toBe(road!(lost));
  });

  it('is themselves, if they are who is new', () => {
    const came = happened('newcomer', 9, 'Edda');
    useGameStore.setState({ chronicle: [came] });
    expect(says(EDDA)[0]).toBe(HAPPENINGS.newcomer.self!(came).says);
    expect(says(WAT)[0]).toContain('Edda');
  });

  it('is what the player could do for them, before the weather and all that', () => {
    const wishes = (who: Villager) => wordsOf(who).filter((s) => s.wish).map((s) => s.says).join(' ');
    const bed = piece('b1', 'bed', { owner: 'v1' }), hut = piece('h1', 'hut', { owner: 'v1' });
    useGameStore.setState({ nodes: [node('n1', 'rock')] });
    expect(wishes(as('idle', [hut]))).toContain('no work');
    expect(wishes(as('farmer', [hut]))).toContain('Farm Plot');
    expect(wishes(as('farmer', [hut, piece('p1', 'farmplot')]))).toBe('');
    expect(wishes(as('merchant', [hut, piece('m1', 'market_stall', { built: 0.4 })]))).toContain('Market Stall');
    expect(wishes(as('merchant', [hut, piece('m1', 'market_stall')]))).toBe('');
    expect(wishes(as('defender'))).toContain('Armory');
    expect(wishes(as('defender', [], { loadout: 'bow' }))).toMatch(/^When one of us is knocked down/);
    expect(wishes(as('defender', [piece('i1', 'infirmary')], { loadout: 'bow' }))).toBe('');
    expect(wishes(as('miner'))).toContain('no bed');
    expect(wishes(as('miner', [bed]))).toContain('My bed');
    expect(wishes(as('miner', [hut]))).toBe('');
    expect(wishes(as('miner', [piece('b1', 'bed')]))).toBe(''); // (theirs for the taking, tonight)
    expect(wishes(as('miner', [hut, piece('w1', 'stonewall', { built: 0, ruin: true })]))).toContain('the Castle Wall');
    expect(wishes(as('miner', [hut, piece('w1', 'stonewall', { built: 0, ruin: true, world: SETTLEMENT })]))).toBe('');
    const idler = as('idle', [piece('w1', 'stonewall', { built: 0, ruin: true }), piece('f1', 'campfire')]);
    useGameStore.setState({ inventory: { bread: 9 } }); // (or they would ask for supper as well)
    for (worldEnv.dayCount = 0; worldEnv.dayCount < 30; worldEnv.dayCount++) {
      expect(wordsOf(idler).map((s) => !!s.wish)).toEqual([true, true, true, false]); // (a trade, a bed and the ruin, and no more than four things)
    }
  });

  it('is another trade, if there is nothing to work at for theirs where they live', () => {
    const wish = 'there is no rock here worth hitting';
    expect([TILDA, as('miner')].map((v) => says(v).join().includes(wish))).toEqual([true, true]);
    useGameStore.setState({ nodes: [{ ...node('n1', 'rock'), respawnAt: 1 }, node('n2', 'tree', SETTLEMENT)] }); // (one that is worked out grows back)
    expect([TILDA, as('miner')].map((v) => says(v).join().includes(wish))).toEqual([true, false]);
    expect(lifeOf({ ...TILDA, job: 'lumberjack' }).finds).toBe(true);
    expect(lifeOf(as('merchant')).finds).toBe(true);
  });

  it('is of "the outlaws", not of "outlaws", when nobody knows whose they were, and of the others by their name', () => {
    for (const kind of ['raidWon', 'raidLost'] as const) {
      for (const tell of HAPPENINGS[kind].village) {
        const words = ['outlaws', undefined, 'the Reed Wolves', 'Gilbert the Bad and his bandits'].map((name) => tell(happened(kind, 1, name)).says);
        expect(words).toEqual(['the outlaws', 'the raiders', 'the Reed Wolves', 'Gilbert the Bad and his bandits'].map((who) => expect.stringContaining(` ${who}`)));
      }
    }
  });

  it('is the bed they will have tonight: with a hut that stands empty they ask for none, whosever it was', () => {
    const sleeps = (who: Villager) => lifeOf(who).sleeps, bed = piece('b1', 'bed', { owner: 'v1' });
    expect(sleeps(as('miner', [bed, piece('h1', 'hut')]))).toBeNull();
    expect(sleeps(as('miner', [piece('h1', 'hut', { owner: 'v2' })]))).toBe('none');
    const wat = as('miner', [piece('h1', 'hut', { owner: 'v2' })]);
    useGameStore.setState({ villagers: [wat, { ...EDDA, job: 'defender' }] }); // (a guard sleeps in the open)
    expect(sleeps(wat)).toBeNull();
  });

  it('is a seat at a table that is theirs, or that they are on', () => {
    const table = piece('t1', 'long_table'), folk = Array.from({ length: 5 }, (_, i): Villager => ({ ...WAT, id: `f${i}`, ateOn: 8 }));
    const lives = (buildings: PlacedBuilding[]) => { useGameStore.setState({ villagers: [...folk, TILDA], buildings }); return [...folk, TILDA].map((v) => lifeOf(v)); };
    expect(lives([]).map(({ seat, supper }) => [seat, supper])).toEqual([...folk, TILDA].map(() => [false, null]));
    expect(lives([table]).map(({ seat, supper }) => [seat, supper])).toEqual([[true, 'fed'], [true, 'fed'], [true, 'fed'], [true, 'fed'], [false, 'fed'], [false, null]]);
    registerVillagerMob('f4', 0, 0).sits = seatOf(table, 0);
    expect(lifeOf(folk[4]).seat).toBe(true);
  });

  it('is the tavern at home: where they go in the evening, or are; nobody else speaks of it', () => {
    const tavern = piece('p1', 'tavern'), hut = piece('h1', 'hut');
    const says = (who: Villager, buildings: PlacedBuilding[], indoors?: string) => {
      useGameStore.setState({ buildings });
      registerVillagerMob(who.id, 0, 0).indoors = indoors;
      return lifeOf(who).tavern;
    };
    expect([says(WAT, [tavern]), says(WAT, [tavern, hut], 'h1'), says(WAT, [tavern], 'p1')]).toEqual(['there', 'there', 'in']);
    expect([says(WAT, []), says(WAT, [{ ...tavern, built: 0.5 }]), says({ ...WAT, job: 'defender' }, [tavern], 'p1'), says(TILDA, [tavern]), says(TILDA, [{ ...tavern, world: TILDA.world }], 'p1')]).toEqual(Array(5).fill(null));
  });

  it('is a feast once everybody eats, and that there could be one when there was none for days; a guard has only heard the horn', () => {
    const wat = as('miner', [piece('f1', 'campfire')], { ateOn: 9 }), ada: Villager = { ...EDDA, id: 'g1', name: 'Ada', job: 'defender' };
    const feast = (part: Feast['part'] | null) => {
      setFeast(part && { fire: { id: 'f1', x: 30, z: 30 }, set: [], places: [], taken: new Map(), part, since: 0 });
      return [lifeOf(wat).feast, lifeOf(wat).supper, lifeOf(ada).feast];
    };
    expect(feast(null)).toEqual(['missed', 'fed', null]);
    useGameStore.setState({ chronicle: [happened('feast', 9)] });
    expect(feast(null)).toEqual([null, 'fed', null]);
    setWorkSignal('v1', { active: true, targetId: 'feast', kind: FEAST });
    expect([feast('comes'), feast('eats'), feast('goes')]).toEqual([[null, null, null], ['on', 'fed', null], [null, 'fed', null]]);
    feast(null);
    clearWorkSignal('v1');
    const [first] = says(wat), [hers] = says(ada);
    expect(HAPPENINGS.feast.village.map((tell) => tell(happened('feast', 9)).says)).toContain(first);
    expect(hers).toMatch(/I would rather keep watch/);
  });

  it('is their supper: their thanks for it, or that there is nothing to eat by the fire', () => {
    const supper = (who: Villager, bread: number) => { useGameStore.setState({ inventory: { bread } }); return lifeOf(who).supper; };
    const fire = piece('f1', 'campfire'), wat = as('miner', [fire]), fed = { ...wat, ateOn: 8 };
    expect([supper(wat, 3), supper(wat, 4), supper(fed, 0), supper({ ...wat, ateOn: 7 }, 0)]).toEqual(['wanting', null, 'fed', 'wanting']);
    expect([supper({ ...wat, job: 'defender' }, 0), supper(TILDA, 0), supper(as('miner'), 0)]).toEqual([null, null, null]); // (who eats elsewhere, and where no fire is)
  });

  it('is a part of the castle that lies in ruins too, until somebody has begun to build it up', () => {
    const { keep } = game(), ruin = (built: number) => {
      useGameStore.setState({ keep: { ...keep, x: 0, z: 0, parts: { n: 'wall_low' }, built: { n: built }, ruined: { n: true } } as typeof keep });
      return lifeOf(WAT).ruin;
    };
    expect([ruin(0), ruin(0.3), lifeOf(TILDA).ruin]).toEqual(['the Low Wall', null, null]);
    expect(lifeOf(as('miner', [piece('w1', 'stonewall', { built: 0.3, ruin: true })])).ruin).toBeNull();
  });

  it('is no news to them that a newer game has written down, which this one has no words for', () => {
    useGameStore.setState({ chronicle: [happened('campBurned', 9, 'the Reed Wolves'), happened('eclipse' as HappeningKind, 9)] });
    expect(says(WAT)[0]).toContain('the Reed Wolves');
  });

  it('is a friend who lives where they do, and stays one', () => {
    expect(lifeOf(TILDA).friend).toBeNull();
    const many = Array.from({ length: 6 }, (_, i): Villager => ({ id: `n${i}`, name: `N${i}`, job: 'miner' }));
    useGameStore.setState({ villagers: [WAT, ...many] });
    const { friend } = lifeOf(WAT);
    useGameStore.setState({ villagers: [TILDA, ...many.filter((v) => v === friend || v.id > 'n2'), WAT].reverse() });
    expect(lifeOf(WAT).friend).toBe(friend);
  });

  it('is not the same friend for everybody, and none for whoever has only just come', () => {
    const many = Array.from({ length: 9 }, (_, i): Villager => ({ id: `v${i + 1}`, name: `N${i + 1}`, job: 'miner' }));
    useGameStore.setState({ villagers: many });
    const friends = () => many.map((v) => lifeOf(v).friend?.id);
    const before = friends(), liked = before[0]!;
    expect(new Set(before).size).toBeGreaterThanOrEqual(4);
    for (const came of ['newcomer', 'wonOver'] as const) {
      useGameStore.setState({ chronicle: [happened(came, 8, many.find((v) => v.id === liked)!.name)] });
      expect(friends()).not.toContain(liked);
      expect(lifeOf(many.find((v) => v.id === liked)!).friend).toBeNull();
    }
    worldEnv.dayCount = 12;
    expect(friends()).toEqual(before);
  });
});

describe('a talk', () => {
  const talk = () => useRoad.getState().talk!;
  const answers = () => talk().choices.map((c) => c.words);
  const say = (words: string) => talk().choices.find((c) => c.words === words)!.act();

  it('begins with a greeting by the hour, has an answer to each thing, and ends when there is no more to say', () => {
    const words = wordsOf(WAT);
    talkTo('v1');
    expect([talk().where, talk().who, inTalk.with, game().panel]).toMatchObject(['At your homestead', { name: 'Wat', what: 'a lumberjack' }, 'v1', 'meeting']);
    expect(talk().words).toBe(`Good day, Rowan. ${words[0].says}`);
    words.forEach((s: Saying, n) => {
      if (n) expect(talk().words).toBe(s.says);
      const last = n === words.length - 1, more = last ? [] : [n ? 'And what else?' : 'What else is there?'];
      expect(answers()).toEqual([s.answer!.words, ...more, 'Keep well.']);
      if (n % 2) say(s.answer!.words);
      if (n % 2) expect([talk().words, answers()]).toEqual([s.answer!.back, [...more, 'Keep well.']]);
      say(last ? 'Keep well.' : more[0]);
    });
    expect([useRoad.getState().talk, inTalk.with, game().panel]).toEqual([null, null, 'none']);
  });

  it.each([[8, 'Good morning'], [13, 'Good day'], [18.5, 'Good evening'], [21, 'Good evening'], [23, 'A late hour to be out'], [3, 'A late hour to be out']])('at %s o\'clock begins with "%s"', (hour, hello) => {
    Object.assign(worldEnv, { time: hour / 24, night: 1 });
    talkTo('v1');
    expect(talk().words).toMatch(new RegExp(`^${hello}, Rowan\\. [A-Z]`));
  });

  it('says where it is, and what they are', () => {
    talkTo('s1');
    expect([talk().where, talk().who!.what]).toEqual([`At ${nameOfWorld(SETTLEMENT)}`, 'a miner']);
    expect([whatIs({ ...WAT, job: 'idle' }), whatIs({ ...WAT, job: 'herbalist' })]).toEqual(['without work yet', 'an herbalist']);
  });

  it('is not begun with a guard who is knocked down, has somebody to fight, or is not up on his post yet', () => {
    const ada: Villager = { ...WAT, id: 'g1', job: 'defender' };
    expect(hasTime(ada)).toBe(false); // (not drawn yet)
    const ds = registerDefender('g1', 0, 0, 0);
    expect(hasTime(ada)).toBe(true);
    ds.busy = true;
    expect(hasTime(ada)).toBe(false);
    Object.assign(ds, { busy: false, state: 'downed' });
    expect(hasTime(ada)).toBe(false);
  });

  it('goes on in a settlement whatever comes to the homestead, but not with its own raid at the gate', () => {
    raid = true;
    expect([hasTime(WAT), hasTime(TILDA)]).toEqual([false, true]);
    raid = false;
    settlementRaidState.active = true;
    expect(hasTime(TILDA)).toBe(false);
    settlementRaidState.active = false;
  });

  it('is not begun with whoever is asleep or has a raid on their hands, and is over when one begins, or when they leave', () => {
    villagerMobs.v1 = { x: 0, z: 0, abed: 'b1' };
    talkTo('v1');
    expect([hasTime(WAT), useRoad.getState().talk]).toEqual([false, null]);
    delete villagerMobs.v1;
    talkTo('v1');
    stepVillageTalk();
    expect(inTalk.with).toBe('v1');
    raid = true;
    stepVillageTalk();
    expect([hasTime(WAT), useRoad.getState().talk, game().panel]).toEqual([false, null, 'none']);
    raid = false;
    talkTo('v1');
    useGameStore.setState({ villagers: [EDDA] });
    stepVillageTalk();
    expect(useRoad.getState().talk).toBeNull();
  });
});
