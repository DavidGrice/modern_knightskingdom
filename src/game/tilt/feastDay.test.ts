// The lists on a feast day: when they are dressed, who sits there and what they do, and Cedric's men, who ride as well.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { wrapAngle } from '@/lib/math';
import { piece } from '@/testing/foe';
import { plate } from '@/testing/ground';
import { begin, game } from '@/testing/session';
import { useEnemyStore } from '../combat';
import { LISTS_ON_A_FEAST_DAY, LISTS_SEATS, LISTS_STANDING, LISTS_WAITING, MADE, sizeOf } from '../data/dressing';
import { MERRY_FOR } from '../data/feast';
import { AT_THE_BARREL, OF_THE_LISTS, OWN_SAY, SEEN, SHOUTS, TO_THE_LISTS, WATCHERS_SAY } from '../data/listsWords';
import { GILBERT, OPPONENTS, RICHARD, RIVALS, WEEZIL } from '../data/tilt';
import { placeAt } from '../data/worlds';
import { raidPlan } from '../directors/state';
import { useRoad } from '../encounters/folk';
import { closeTalk } from '../encounters/talk';
import type { Folk } from '../encounters/types';
import { worldEnv } from '../env';
import { EAST, yawTo } from '../facing';
import { mountGround, unmountGround } from '../ground';
import { runKnockOutHooks } from '../knockOutHooks';
import { playerState } from '../playerState';
import { horses, registerHorse, resetRiding } from '../riding';
import { sceneryIn } from '../scenery';
import { solidsIn } from '../solids';
import { useGameStore } from '../store/gameStore';
import type { Villager } from '../types';
import { HALF, onCourse, PASS } from './course';
import { isFeastDayThere, stepFeastDay } from './feastDay';
import { ABOUT, LISTS, LISTS_WORLD } from './grounds';
import { endTilt, rider, rideTheLists, startTilt, tiltOffer } from './lists';
import { areListsDressed, joustNow, useLists } from './now';
import { POINTS, type Hit, type Skill } from './rules';

const TODAY = 9, DONE = ['forge_ahead'], MET_CEDRIC = [...DONE, 'knights_arms'], STEED = 'horse2';
const OWN: Villager[] = [{ id: 'v1', name: 'Wat', job: 'miner' }, { id: 'v2', name: 'Edda', job: 'farmer' }, { id: 'v3', name: 'Rolf', job: 'defender' }, { id: 'v4', name: 'Tilda', job: 'miner', world: 'template-04' }];
const folk = (): readonly Folk[] => useRoad.getState().folk, named = (name: string) => folk().find((f) => f.name === name);
const step = (seconds = 0.3, dt = 0.1) => { for (let t = 0; t < seconds; t += dt) stepFeastDay(dt); };
/** the player comes there, by the road from the northeast */
const come = (more: Parameters<typeof begin>[0] = {}, time = 0.45) => {
  begin({ destination: LISTS_WORLD, completedQuests: DONE, chronicle: [{ kind: 'feast', day: TODAY - 1 }], villagers: OWN, ...more });
  Object.assign(playerState, { ...placeAt(LISTS_WORLD, 'arrival'), y: 0, yaw: 0 });
  Object.assign(worldEnv, { time, night: 0, rain: 0, dayCount: TODAY }); // (a new game has a morning of its own)
  step();
};
let said: string[] = [];

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  worldEnv.dayCount = TODAY;
  mountGround(LISTS_WORLD, plate(LISTS.x, 0, LISTS.z, 120));
  registerHorse(STEED, 'l7339200', LISTS.x + 30, LISTS.z, LISTS_WORLD);
  said = [];
});
afterEach(() => {
  endTilt('left');
  resetRiding();
  delete horses[STEED];
  useGameStore.setState({ destination: null });
  step();
  unmountGround();
  vi.restoreAllMocks();
});

describe('what is set out there', () => {
  it('leaves the way of the horses free, and stands where nobody may have built', () => {
    const boxes = LISTS_ON_A_FEAST_DAY.map(({ what, x, z, yaw = 0 }) => {
      const [w, , d] = sizeOf(what), across = Math.abs(Math.sin(yaw)) > 0.5;
      return { what, x, z, hx: (across ? d : w) / 2, hz: (across ? w : d) / 2 };
    });
    for (const { what, x, z, hx, hz } of boxes) {
      expect([what, x - hx >= ABOUT.x[0], x + hx <= ABOUT.x[1], z - hz >= ABOUT.z[0], z + hz <= ABOUT.z[1]]).toEqual([what, true, true, true, true]);
      for (const end of ['north', 'south'] as const) for (let far = 0; far <= PASS; far += 0.25) {
        const at = onCourse(end, far), off = Math.hypot(Math.max(0, Math.abs(at.x - x) - hx), Math.max(0, Math.abs(at.z - z) - hz));
        expect(off, `${what} at ${x}, ${z}`).toBeGreaterThan(1.4);
      }
    }
    // whoever stands there, and the horses, whose rump is behind them, are clear of all of it
    const HORSE = { long: 1.6, wide: 0.5 };
    const stood = [...LISTS_STANDING, ...LISTS_WAITING].map(({ x, z }) => ({ x, z, hx: 0.38, hz: 0.38 })), horses = LISTS_WAITING.map(({ horse: { x, z } }) => ({ x, z, hx: HORSE.long, hz: HORSE.wide }));
    for (const at of [...stood, ...horses]) for (const b of [...boxes, ...stood, ...horses]) {
      if (Math.abs(at.x - b.x) + Math.abs(at.z - b.z) > 0) expect([at, b, Math.abs(at.x - b.x) > at.hx + b.hx || Math.abs(at.z - b.z) > at.hz + b.hz]).toEqual([at, b, true]);
    }
    // (each seat is over a bench)
    for (const { x, z } of LISTS_SEATS) expect(LISTS_ON_A_FEAST_DAY.some((b) => b.what === 'bench' && b.x === x && Math.abs(b.z - z) < MADE.bench[2] / 2)).toBe(true);
    expect(HALF).toBeLessThan(ABOUT.z[1]);
  });

  it('is there for as long as a feast makes merry, once Richard is, with nothing of the player in its way', () => {
    const is = (change: object) => isFeastDayThere({ buildings: [], completedQuests: DONE, chronicle: [{ kind: 'feast', day: TODAY }], ...change });
    expect([is({}), is({ chronicle: [{ kind: 'feast', day: TODAY + 1 - MERRY_FOR }] })]).toEqual([true, true]);
    expect([is({ chronicle: [{ kind: 'feast', day: TODAY - MERRY_FOR }] }), is({ chronicle: [] }), is({ completedQuests: [] })]).toEqual([false, false, false]);
    const built = (dx: number, dz: number, home = false) => is({ buildings: [piece('b', 'hut', LISTS.x + dx, LISTS.z + dz, home ? {} : { world: LISTS_WORLD })] });
    expect([built(-10, 0), built(0, 0), built(4, 15), built(-10, 0, true), built(20, 0), built(0, 40)]).toEqual([false, false, false, true, true, true]);
  });

  it('stands in the scenery, solid, from the moment the player comes until they leave, though the day be over', () => {
    const benches = () => sceneryIn(LISTS_WORLD).flatMap(({ of }) => of).filter(({ what }) => what === 'bench').length;
    come({ chronicle: [] });
    const without = solidsIn(LISTS_WORLD).length;
    expect([areListsDressed(), benches(), folk()]).toEqual([false, 0, []]);
    useGameStore.setState({ destination: null });
    step();
    come();
    expect([areListsDressed(), benches()]).toEqual([true, 7]);
    expect(sceneryIn(LISTS_WORLD)).toBe(sceneryIn(LISTS_WORLD));
    expect(solidsIn(LISTS_WORLD).length).toBeGreaterThan(without + 20);
    worldEnv.dayCount += MERRY_FOR;
    step();
    expect([areListsDressed(), benches(), folk().length > 0]).toEqual([true, 7, true]);
    useGameStore.setState({ destination: null });
    step();
    expect([areListsDressed(), benches(), folk()]).toEqual([false, 0, []]);
  });

  it('makes way for what the player builds there', () => {
    come();
    useGameStore.setState({ buildings: [piece('b', 'hut', LISTS.x - 10, LISTS.z, { world: LISTS_WORLD })] });
    step();
    expect([areListsDressed(), folk()]).toEqual([false, []]);
    // (Richard rides all the same)
    expect(tiltOffer(game())!.button).toBe('Joust');
  });
});

describe('who looks on', () => {
  it("is the player's own people from home, but no guard, and some from elsewhere, each on a seat of their own", () => {
    come();
    const seated = folk().filter((f) => f.held === 'seated'), standing = folk().filter((f) => f.held !== 'seated');
    expect(folk().filter(({ name }) => OWN.some((v) => v.name === name)).map(({ name, what }) => [name, what])).toEqual([['Wat', 'a miner'], ['Edda', 'a farmer']]);
    expect([seated.length, standing.length, new Set(folk().map((f) => f.name)).size]).toEqual([8, 2, 10]);
    const seats = LISTS_SEATS.map(({ x, z }) => `${LISTS.x + x} ${LISTS.z + z}`), taken = seated.map(({ x, z }) => `${x} ${z}`);
    expect([new Set(taken).size, taken.every((at) => seats.includes(at)), seated.every((f) => f.post === EAST)]).toEqual([8, true, true]);
    for (const f of standing) expect(f.cup).toBe(true);
    // each has something to say, and no two the same
    const told = folk().map((f) => { f.offers!.take(); return useRoad.getState().talk!.words; });
    expect(new Set(told).size).toBe(10);
    for (const f of standing) expect(AT_THE_BARREL.map(({ says }) => `Good morning. ${says}`)).toContain(told[folk().indexOf(f)]);
    for (const f of folk()) expect(f.offers!.label).toBe(`Talk to ${f.name}`);
    named('Wat')!.offers!.take();
    expect([game().panel, useRoad.getState().talk]).toEqual(['meeting', expect.objectContaining({ where: 'At the lists', words: `Good morning. ${OWN_SAY[0].says}` })]);
  });

  it('is nobody by night or in the rain; they come and go when the player does not look', () => {
    come({ completedQuests: MET_CEDRIC }, 23.5 / 24);
    expect([areListsDressed(), folk()]).toEqual([true, []]);
    // in the morning, before the player's eyes, or right behind him: nobody comes out of thin air
    worldEnv.time = 0.4;
    const look = (yaw: number) => { playerState.yaw = yaw; step(); return folk().length; }, benches = yawTo(playerState, { x: LISTS.x - 6, z: LISTS.z }), { z } = playerState;
    const off = () => { playerState.z = z - 30; };
    expect([look(benches), look(benches + Math.PI)]).toEqual([0, 0]);
    off();
    expect([look(benches), look(benches + Math.PI)]).toEqual([0, 12]);
    // ...or goes into it
    worldEnv.rain = 0.6;
    expect(look(benches)).toBe(12);
    playerState.z = z;
    expect(look(benches + Math.PI)).toBe(12);
    off();
    expect(look(benches + Math.PI)).toBe(0);
  });

  it('is gone with a knock-out', () => {
    come();
    runKnockOutHooks();
    expect([areListsDressed(), folk()]).toEqual([false, []]);
  });
});

describe('a joust before them', () => {
  const pos = { current: new THREE.Vector3() }, yaw = { current: 0 }, pitch = { current: 0 };
  /** what the dice have to say for this to come of his lance */
  const rolls = (his: Hit, { hits, chest, square }: Skill) => ({ miss: 0.999, shield: (hits + chest) / 2, chest: (chest + square) / 2, square: 0 })[his];
  /** goes on until `until`, with whatever came of the lances as it is given here */
  function ride(met: { mine: Hit; his: Hit }, until: () => boolean = () => !joustNow()) {
    for (let i = 0; i < 9000 && !until(); i++) {
      const joust = joustNow(), had = joust?.tilt.met, dice = joust && vi.spyOn(Math, 'random').mockReturnValue(rolls(met.his, joust.foe.skill));
      rideTheLists(pos, yaw, pitch, 1 / 30);
      dice?.mockRestore();
      if (joust && joust.tilt.met && !had) {
        const { tilt } = joust;
        expect(tilt.met!.his).toBe(met.his);
        tilt.points.mine += POINTS[met.mine] - POINTS[tilt.met!.mine];
        tilt.met = { ...met };
      }
      vi.advanceTimersByTime(1000 / 30); // (what is called out stands there for as long as it takes to read)
      stepFeastDay(1 / 30);
    }
  }
  const words = () => said;
  /** what somebody speaks of first */
  const tells = (name: string) => { named(name)!.offers!.take(); const { words: w } = useRoad.getState().talk!; closeTalk(); return w.replace(/^Good \w+\. /, ''); };
  /** ...and what they say back to the first answer */
  const answers = (name: string) => { named(name)!.offers!.take(); useRoad.getState().talk!.choices[0].act(); const { words: w } = useRoad.getState().talk!; closeTalk(); return w; };
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  beforeEach(async () => {
    const { useSubtitle } = await import('../subtitles');
    const off = useSubtitle.subscribe(({ line }) => { if (line) said.push(`${line.speaker}: ${line.text}`); });
    return off;
  });

  it('has them turn after the riders, as far as one can on a bench, and before them again afterwards', () => {
    come();
    startTilt(RICHARD);
    const { tilt } = joustNow()!;
    ride({ mine: 'miss', his: 'miss' }, () => tilt.part === 'ready' && tilt.at > 2);
    const seated = folk().filter((f) => f.held === 'seated');
    const off = seated.map((f) => wrapAngle(f.yaw - EAST)), mine = rider(tilt, 'mine');
    expect(mine.z).toBeLessThan(LISTS.z);
    // some of them look to the north, where the player is, the others to the south, where Richard is
    const north = off.filter((o) => o > 0.5).length;
    expect([north >= 3, north <= 5, off.filter((o) => o < -0.5).length]).toEqual([true, true, 8 - north]);
    for (const o of off) expect(Math.abs(o)).toBeLessThanOrEqual(0.901);
    // those at the barrels put down their cups, and turn as far as they like
    const standing = folk().filter((f) => f.held !== 'seated');
    for (const f of standing) expect([f.cup, wrapAngle(f.yaw - yawTo(f, mine))]).toEqual([false, expect.closeTo(0, 1)]);
    endTilt('left');
    stepFeastDay(0.1);
    for (const f of seated) expect([f.post, f.doing]).toEqual([EAST, expect.objectContaining({ do: 'stand', heedless: undefined })]);
    expect(standing.map((f) => f.cup)).toEqual([true, true]);
  });

  it('has them cheer and call out at what comes of it, and speak of it afterwards', () => {
    come({ completedQuests: MET_CEDRIC });
    startTilt(WEEZIL);
    ride({ mine: 'square', his: 'miss' }, () => !!joustNow()!.tilt.met);
    stepFeastDay(1 / 30);
    expect([!!named('Wat')!.gesture, !!named('Edda')!.gesture]).toEqual([true, false]);
    const shouts = words().map((line) => line.split(': ')[1]);
    expect((SHOUTS.he as readonly string[]).includes(shouts.at(-1)!)).toBe(true);
    ride({ mine: 'square', his: 'miss' });
    stepFeastDay(0.1);
    expect(tells('Wat')).toBe(SEEN.won[0]('Weezil').says);
  });

  it('is not talked over: whoever calls out as they set off waits until the other rider has been read', () => {
    come();
    startTilt(RICHARD);
    const lines = () => words().map((line) => line.split(': ')), off = SHOUTS.off as readonly string[];
    ride({ mine: 'miss', his: 'miss' }, () => joustNow()!.tilt.pass === 2 && !!joustNow()!.tilt.met);
    expect(lines().filter(([, text]) => off.includes(text))).toHaveLength(1);
    expect(lines()[0]).toEqual(['Richard', RICHARD.says.before[0]]);
    expect(off).not.toContain(lines()[1][1]);
  });

  it('makes only those glad who look after whoever has hit: nobody waves as their own rider goes into the sand', () => {
    const many = ['Wat', 'Edda', 'Hilda', 'Osric'].map((name, i): Villager => ({ id: `v${i}`, name, job: 'miner' }));
    come({ villagers: many });
    const glad = (met: Parameters<typeof ride>[0]) => {
      for (const f of folk()) f.gesture = undefined;
      startTilt(RICHARD);
      ride(met, () => !!joustNow()!.tilt.met);
      const waves = folk().map((f) => !!f.gesture);
      endTilt('left');
      stepFeastDay(0.1);
      return waves;
    };
    // (of the player's own people the second has bet against him, and has to live with it)
    const forHim = glad({ mine: 'miss', his: 'chest' }), forPlayer = forHim.map((is) => !is), all = forHim.map(() => true), none = forHim.map(() => false);
    expect(forHim.slice(0, 4)).toEqual([false, true, false, false]);
    expect([glad({ mine: 'shield', his: 'square' }), glad({ mine: 'chest', his: 'miss' }), glad({ mine: 'square', his: 'chest' }), glad({ mine: 'chest', his: 'shield' }), glad({ mine: 'miss', his: 'miss' }), glad({ mine: 'square', his: 'square' })])
      .toEqual([forHim, forPlayer, forPlayer, all, none, none]);
    // whoever has put a bun on the player is for them
    const bun = folk().findIndex((f) => { f.offers!.take(); return /a bun on you/.test(useRoad.getState().talk!.words); });
    expect(bun < 0 || forPlayer[bun]).toBe(true);
    closeTalk();
  });

  it('is spoken of as it was, by whoever has seen it', () => {
    come();
    startTilt(RICHARD);
    ride({ mine: 'miss', his: 'square' });
    stepFeastDay(0.1);
    expect([tells('Wat'), tells('Edda'), answers('Edda')]).toEqual([SEEN.thrown[0]('Richard').says, SEEN.thrown[1]('Richard').says, SEEN.thrown[1]('Richard').answer!.back]);
    // (beaten on points, and in the saddle still)
    startTilt(RICHARD);
    ride({ mine: 'miss', his: 'chest' });
    stepFeastDay(0.1);
    expect(answers('Edda')).toBe(SEEN.lost[1]('Richard').answer!.back);
    // one that is broken off is not worth a word, nor is one by night, before nobody
    const again = (time?: number) => { useGameStore.setState({ destination: null }); step(); come({}, time); };
    again();
    startTilt(RICHARD);
    ride({ mine: 'miss', his: 'miss' }, () => joustNow()!.tilt.pass === 2);
    endTilt('left');
    step();
    expect(tells('Wat')).toBe(OWN_SAY[0].says);
    again(0.1);
    startTilt(RICHARD);
    ride({ mine: 'square', his: 'miss' });
    expect(folk()).toEqual([]);
    worldEnv.time = 0.45;
    Object.assign(playerState, { x: LISTS.x + 40, z: LISTS.z - 30, yaw: yawTo({ x: 0, z: 0 }, { x: 1, z: 0 }) });
    step();
    expect(tells('Wat')).toBe(OWN_SAY[0].says);
  });
});

describe("Cedric's men", () => {
  it('are there once his camp is known, each with an offer of his own, and nobody else asks on their behalf', () => {
    come();
    expect([named('Weezil'), tiltOffer(game(), 'weezil')]).toEqual([undefined, null]);
    useGameStore.setState({ destination: null });
    step();
    expect(tiltOffer(game(), 'weezil')).toBeNull();
    come({ completedQuests: MET_CEDRIC });
    expect(useLists.getState().waiting).toEqual(RIVALS);
    expect(tiltOffer(game(), 'gilbert')).toMatchObject({ title: 'Ride against Gilbert the Bad', words: GILBERT.says.asks, button: 'Joust' });
    named('Weezil')!.offers!.take();
    const talk = useRoad.getState().talk!;
    expect([talk.words, talk.choices.map((c) => c.words)]).toEqual([WEEZIL.says.asks, ['Let us ride!', 'Not today.']]);
    talk.choices[0].act();
    expect([joustNow()!.foe, useRoad.getState().talk, game().panel]).toEqual([WEEZIL, null, 'none']);
  });

  it('get into the saddle at once, and stand there again as soon as it is over', () => {
    come({ completedQuests: MET_CEDRIC });
    playerState.yaw = yawTo(playerState, { x: LISTS.x - 6, z: LISTS.z + 14 });
    startTilt(GILBERT);
    stepFeastDay(0.05);
    expect([named('Gilbert the Bad'), !!named('Weezil'), useLists.getState().waiting]).toEqual([undefined, true, [WEEZIL]]);
    endTilt('left');
    stepFeastDay(0.05);
    expect([!!named('Gilbert the Bad'), useLists.getState().waiting]).toEqual([true, RIVALS]);
    // (one right after the other, without a moment between them)
    startTilt(GILBERT);
    stepFeastDay(0.05);
    endTilt('left');
    startTilt(WEEZIL);
    stepFeastDay(0.05);
    expect([!!named('Gilbert the Bad'), named('Weezil'), useLists.getState().waiting]).toEqual([true, undefined, [GILBERT]]);
  });

  it('stand there again though it has begun to rain, or grown late, and go with all the others', () => {
    for (const late of [{ rain: 0.6 }, { time: 23 / 24 }]) {
      come({ completedQuests: MET_CEDRIC });
      playerState.yaw = yawTo(playerState, { x: LISTS.x - 6, z: LISTS.z + 14 });
      startTilt(WEEZIL);
      step();
      Object.assign(worldEnv, late);
      step();
      endTilt('left');
      step();
      expect([!!named('Weezil'), folk().length]).toEqual([true, 12]);
      Object.assign(playerState, { x: LISTS.x + 60, z: LISTS.z, yaw: yawTo({ x: 0, z: 0 }, { x: 1, z: 0 }) });
      step();
      expect(folk()).toEqual([]);
      useGameStore.setState({ destination: null });
      step();
    }
  });

  it("are not both there while Gilbert leads a raid on the player's home: he goes unseen, and rides against nobody meanwhile", () => {
    come({ completedQuests: MET_CEDRIC });
    playerState.yaw = yawTo(playerState, { x: LISTS.x - 6, z: LISTS.z + 14 });
    const raid = (source: typeof raidPlan.source) => { raidPlan.source = source; step(); };
    for (const source of [{ house: null, band: 'template-07' }, { house: 'cedric', band: null }] as const) {
      raid(source);
      expect(tiltOffer(game(), 'gilbert')!.button).toBe('Joust');
    }
    // (he leads a band's raid whose captain is on the run)
    useEnemyStore.getState().spawn('gilbert', 0, 60, true, undefined, true, false, 1, false, null);
    expect(tiltOffer(game(), 'gilbert')!.button).toBeUndefined();
    useEnemyStore.getState().clear();
    // the horn is blown while he waits for an answer
    named('Gilbert the Bad')!.offers!.take();
    raid({ house: null, band: null });
    const said = () => { const { words, choices } = useRoad.getState().talk!; return [words.slice(0, 13), ...choices.map((c) => c.words)]; };
    expect(said()).toEqual(['You can leave', 'Let us ride!', 'Not today.']);
    useRoad.getState().talk!.choices[0].act();
    expect([joustNow(), said()]).toEqual([null, ['I have to go.', 'Not today.']]);
    closeTalk();
    expect([!!named('Gilbert the Bad'), tiltOffer(game(), 'gilbert'), tiltOffer(game(), 'weezil')!.button]).toEqual([true, { title: 'Ride against Gilbert the Bad', words: expect.stringMatching(/^I have to go/) }, 'Joust']);
    Object.assign(playerState, { x: LISTS.x + 60, z: LISTS.z, yaw: yawTo({ x: 0, z: 0 }, { x: 1, z: 0 }) });
    step();
    expect([named('Gilbert the Bad'), folk().length, useLists.getState().waiting]).toEqual([undefined, 11, [WEEZIL]]);
    // nor is he for whoever comes there now, until it is over
    for (const destination of [null, LISTS_WORLD]) {
      useGameStore.setState({ destination });
      step();
    }
    expect([named('Gilbert the Bad'), folk().length]).toEqual([undefined, 11]);
    raid(null);
    expect([!!named('Gilbert the Bad'), tiltOffer(game(), 'gilbert')!.button]).toEqual([true, 'Joust']);
  });

  it('say why not, without an answer that would start one', () => {
    come({ completedQuests: MET_CEDRIC });
    delete horses[STEED];
    named('Gilbert the Bad')!.offers!.take();
    const talk = useRoad.getState().talk!;
    expect([talk.words, talk.choices.map((c) => c.words)]).toEqual(["Richard's horse is not here yet. Give it a moment.", ['Not today.']]);
  });
});

describe('every word of it', () => {
  it('is whole sentences, short enough for the window', () => {
    const talk = [...WATCHERS_SAY, ...AT_THE_BARREL, ...OWN_SAY, OF_THE_LISTS, ...Object.values(SEEN).flatMap((of) => of.flatMap((tell) => [tell('Gilbert the Bad'), tell('Richard')]))].flatMap(({ says, answer }) => [says, answer!.words, answer!.back]);
    const lines = OPPONENTS.flatMap(({ says: { before, after, left, built } }) => [...before, left, built, ...Object.values(after).flatMap(({ up, down }) => [...up, ...down])]);
    for (const words of [...talk, ...lines, ...Object.values(SHOUTS).flat(), TO_THE_LISTS]) {
      expect(words).toMatch(/^[A-Z][^]*[.!?]$/);
      expect(words.length, words).toBeLessThan(150);
    }
    for (const { says } of OPPONENTS) expect(says.asks.length).toBeLessThan(190);
  });
});
