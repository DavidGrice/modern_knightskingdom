// A word with somebody behind the bars, as the player has it: who can be talked to, what they tell, and what becomes of them.
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { piece } from '@/testing/foe';
import { begin, game } from '@/testing/session';
import { captainOnMap } from '../captainWords';
import { captainFallen, captainNo, leaderOf } from '../captains';
import { PARTING, PRISONERS_SAY, ransomOf } from '../data/fates';
import { KIND_FIGURE } from '../data/enemies';
import { INTERIOR_RESIDENTS } from '../data/cast/interiorResidents';
import { roadEntry } from '../data/road';
import { INTERIORS, enterSpawnFor, pocketFor } from '../data/interiors';
import { raidSeedFor, raidSides, sidesNamed } from '../directors/approach';
import { stepRoads } from '../encounters/director';
import { useRoad } from '../encounters/folk';
import { worldEnv } from '../env';
import { freshHideouts, hideoutOf } from '../hideouts';
import { cellSpots, inTheCell } from '../indoors';
import { findTarget } from '../interaction/findTarget';
import { performAction } from '../interaction/performAction';
import { NO_GIFTS } from '../mosaic/gifts';
import { rebuildNav } from '../navgrid';
import { frameOf } from '../playerPhysics/body';
import { playerState } from '../playerState';
import { roomFor } from '../solidGeometry';
import { furnitureOf } from '../solids';
import { useGameStore } from '../store/gameStore';
import * as subtitles from '../subtitles';
import type { Prisoner } from '../types';
import { talkToPrisoner } from './fate';
import { BINDABLE, mostIn } from './rules';
import { stepPrisoners } from './step';

const RIVER = 'template-03', KINDS = ['oc6094-2', 'c6_jail', 'oc6094b5'], CELL = piece('cell', 'oc6094-2', 60, 100), BED = piece('bed', 'bed', 80, 100);
let notes: string[] = [];
const called = vi.fn();
const prisoner = (id: number, o: Partial<Prisoner> = {}): Prisoner => ({ id, kind: 'bandit', name: `Man ${id}`, band: null, day: 1, jail: 'cell', ...o });
const talk = () => useRoad.getState().talk;
const answers = () => talk()!.choices.map(({ words }) => words);
const says = (start: string) => talk()!.choices.find(({ words }) => words.startsWith(start))!.act();
const folk = () => useRoad.getState().folk;
const goesOn = (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) { stepRoads(0.05); stepPrisoners(); } };
const row = () => hideoutOf(game().hideouts, RIVER)!;
const captain = (o: Partial<Prisoner> = {}): Prisoner => prisoner(1, { kind: 'captain', band: RIVER, captain: { n: 0, rank: 2 }, name: captainNo(RIVER, { n: 0, rank: 2 })!.called, ...o });
/** the player stands in the room of the jail, at its door, and talks to the first of these */
function comesTo(...prisoners: Prisoner[]) {
  useGameStore.setState({ prisoners });
  game().enterInterior('cell');
  notes = [];
  talkToPrisoner(prisoners[0].id);
}
/** what E does for a player at (x, z) in a room who looks at (lx, lz) */
function offered(x: number, z: number, lx: number, lz: number) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(x, 1.6, z);
  camera.lookAt(lx, 1.2, lz);
  camera.updateMatrixWorld(true);
  return findTarget({ camera, pos: { current: camera.position.clone() } }, game())!;
}

beforeEach(() => {
  for (const heard of ['play', 'playVoice', 'playOnDemand', 'playAt'] as const) vi.spyOn(audio, heard).mockImplementation((() => null) as never);
  vi.spyOn(subtitles, 'callOut').mockImplementation(called);
  called.mockClear();
  notes = [];
  begin({ buildings: [CELL], nodes: [], hideouts: freshHideouts(0).map((h) => ({ ...h, strength: 4 })), notify: ((text: string) => { notes.push(text); }) as never });
  useRoad.setState({ folk: [], things: [], talk: null });
  rebuildNav();
  Object.assign(playerState, { x: 60, z: 104, y: 0, yaw: 0, pendingTeleport: null });
  worldEnv.dayCount = 10;
  return () => { vi.restoreAllMocks(); };
});

describe('the words', () => {
  it('are there for everybody whom one can bind, whole sentences and short enough for the window', () => {
    for (const kind of BINDABLE) {
      const { hello, tells } = PRISONERS_SAY[kind]!;
      for (const words of [...hello, tells]) {
        expect(words, kind).toMatch(/^[A-Z][^]*[.?!]$/);
        expect(words.length, words).toBeLessThan(150);
      }
      expect(ransomOf({ kind }, NO_GIFTS), kind).toBeGreaterThanOrEqual(15);
    }
  });
});

describe('in the room of a jail', () => {
  it('one can talk to each of all whom it takes, at whom one looks, and leave by looking elsewhere', () => {
    for (const type of KINDS) {
      const jail = piece('j', type, 60, 100), prisoners = Array.from({ length: mostIn(type) }, (_, i) => prisoner(i + 1, { jail: 'j' }));
      useGameStore.setState({ buildings: [jail], prisoners, interior: 'j' });
      const there = inTheCell(jail, prisoners), { x, z } = enterSpawnFor(INTERIORS[type], pocketFor(type, 'j'));
      expect(there, type).toHaveLength(prisoners.length);
      for (const { p, at } of there) {
        // (from two steps before them, as far as the bars let one)
        const { bars = 0 } = INTERIORS[type], near = bars ? pocketFor(type, 'j').z + bars - 0.4 : at.z - 1.2;
        expect(offered(at.x, near, at.x, at.z), `${type} ${p.id}`).toMatchObject({ kind: 'prisoner', id: `${p.id}`, label: `Talk to Man ${p.id}`, duration: 0, once: true, actionable: true });
      }
      expect(offered(x, z, x, z - 2), type).toMatchObject({ kind: 'interior_exit' });
    }
  });

  it('nobody answers for Cutter, who lives in the cell, when the player looks at him from its door', () => {
    const { localX, localZ, npc } = INTERIOR_RESIDENTS['oc6094-2'], room = pocketFor('oc6094-2', 'cell'), { x, z } = enterSpawnFor(INTERIORS['oc6094-2'], room);
    const host = { x: room.x + localX, z: room.z + localZ };
    for (const many of [1, 2, 3, 4]) {
      useGameStore.setState({ prisoners: Array.from({ length: many }, (_, i) => prisoner(i + 1)), interior: 'cell' });
      expect(offered(x, z, host.x, host.z).kind).toBe('interior_exit');
      expect(offered(host.x, host.z - 1.2, host.x, host.z)).toMatchObject({ kind: 'npc', label: `Talk to ${npc.name}` });
    }
  });

  it('nobody stands behind somebody else for a player at its door', () => {
    for (const type of KINDS) {
      const jail = piece('j', type, 60, 100), room = pocketFor(type, 'j'), { x, z } = enterSpawnFor(INTERIORS[type], room), host = INTERIOR_RESIDENTS[type];
      const all = [...cellSpots(jail).slice(0, mostIn(type)), ...(host ? [{ x: room.x + host.localX, z: room.z + host.localZ }] : [])];
      const seen = all.map((at) => Math.atan2(at.x - x, at.z - z)).sort((a, b) => a - b), solids = furnitureOf(jail), { r, step, tall } = frameOf(false);
      for (let i = 1; i < seen.length; i++) expect(seen[i] - seen[i - 1], `${type} ${i}`).toBeGreaterThan(0.15);
      for (const at of all) expect(roomFor(solids, [], at.x, at.z, { r, low: step, high: tall }), type).toBe(true);
    }
  });

  it('the talk is begun by that, and the names are theirs', () => {
    useGameStore.setState({ prisoners: [prisoner(7)] });
    game().enterInterior('cell');
    const [{ at }] = inTheCell(CELL, game().prisoners);
    performAction({} as never, offered(at.x, at.z - 1.2, at.x, at.z), game());
    expect([talk()!.where, talk()!.who!.name, game().panel]).toEqual(['In the Jail Cell', 'Man 7', 'meeting']);
    expect(answers()).toEqual(['Pay me 15 gold, and you are free.', 'Tell me what you know.', 'I will decide what becomes of you.']);
  });
});

describe('what they know', () => {
  it('is where their band has its camp, and where tomorrow\'s raid would come from; and is told once', () => {
    comesTo(prisoner(1, { band: RIVER }));
    expect(row().scouted).toBeFalsy();
    says('Tell me');
    expect(talk()!.words).toContain('Our camp is at the River Landing. I will mark it on your map. ');
    expect(notes).toEqual([]); // (nobody has to tell him twice)
    expect(talk()!.words).toContain(`And if there is a raid tomorrow, it comes from ${sidesNamed(raidSides(raidSeedFor(11)))}.`);
    expect([row().scouted, game().prisoners[0].told]).toEqual([true, true]);
    expect(answers()).toEqual(['Pay me 15 gold, and you are free.', 'I will decide what becomes of you.', 'That is all for now.']);
    says('That is all');
    expect([talk(), game().panel, game().prisoners.length]).toEqual([null, 'none', 1]);
    talkToPrisoner(1);
    expect(answers()).toEqual(['Pay me 15 gold, and you are free.', 'I will decide what becomes of you.', 'That is all for now.']);
  });

  it('has no camp in it that the player knows already, that is empty, or that they never had', () => {
    for (const [band, o] of [[RIVER, { scouted: true }], [RIVER, { strength: 0 }], [null, {}]] as const) {
      useGameStore.setState({ hideouts: game().hideouts.map((h) => (h.destination === RIVER ? { ...h, ...{ scouted: false, strength: 4 }, ...o } : h)) });
      comesTo(prisoner(1, { band }));
      says('Tell me');
      expect(talk()!.words).toMatch(/ If there is a raid tomorrow, it comes from the /);
      expect(talk()!.words).not.toContain('camp is');
      expect(notes).toEqual([]);
    }
  });
});

describe('the ransom', () => {
  it('is the dearer the more somebody is worth', () => {
    expect((['bandit', 'caster', 'siegeCrew', 'shieldedElite', 'royal'] as const).map((kind) => ransomOf({ kind }, NO_GIFTS))).toEqual([15, 25, 25, 30, 40]);
    expect([...[1, 2, 5].map((rank) => ransomOf({ kind: 'captain', captain: { n: 0, rank } }, NO_GIFTS))]).toEqual([60, 80, 140]);
  });

  it('is paid at once, and whoever has paid it walks off to the road from before the player, who has come out with them', () => {
    const { gold = 0 } = game().inventory;
    comesTo(prisoner(1), prisoner(2));
    says('Pay me');
    expect([game().inventory.gold, game().prisoners.map(({ id }) => id), game().interior, talk()]).toEqual([gold + 15, [2], null, null]);
    expect(notes).toEqual(['Man 1 pays 15 gold and is free.']);
    expect(called).toHaveBeenCalledExactlyOnceWith('Man 1', PARTING.ransom);
    const [man] = folk(), out = playerState.pendingTeleport!, from = { x: man.x, z: man.z };
    expect([man.name, man.held]).toEqual(['Man 1', undefined]);
    expect(Math.hypot(man.x - out.x, man.z - out.z)).toBeLessThan(2.5);
    // (ahead of him, as he comes out)
    expect((man.x - out.x) * -Math.sin(out.yaw!) + (man.z - out.z) * -Math.cos(out.yaw!)).toBeGreaterThan(1);
    Object.assign(playerState, out, { pendingTeleport: null });
    goesOn(1);
    expect([man.x, man.z]).toEqual([from.x, from.z]);
    // (by the road, though that is the way past the player)
    const road = roadEntry(), toRoad = () => Math.hypot(man.x - road.x, man.z - road.z), was = toRoad();
    Object.assign(playerState, { x: man.x + ((road.x - man.x) / was) * 3, z: man.z + ((road.z - man.z) / was) * 3 });
    goesOn(6);
    expect(toRoad()).toBeLessThan(was - 4);
    playerState.z = 400;
    goesOn(0.2);
    expect(folk()).toEqual([]);
  });

  it('has them stand beside the player, and not in him, where a wall is close before the door', () => {
    for (const [i, type] of KINDS.entries()) for (const gap of [3.5, 4, 4.5, 5, 6]) {
      const jail = piece('cell', type, 60, 100), wall = [-6, -2, 2, 6].map((x) => piece(`w${x}`, 'wall', 60 + x, 100 + gap));
      useRoad.setState({ folk: [], talk: null });
      useGameStore.setState({ buildings: [jail, ...wall] });
      rebuildNav();
      comesTo(prisoner(1));
      says('Pay me');
      const [man] = folk(), out = playerState.pendingTeleport!;
      expect(Math.hypot(man.x - out.x, man.z - out.z), `${KINDS[i]}, ${gap} m`).toBeGreaterThan(1);
    }
  });

  it('is a fifth more with a picture of the great hall', () => {
    useGameStore.setState({ gifts: { ...NO_GIFTS, ransomTimes: 1.2 }, inventory: {} });
    comesTo(captain());
    says('Pay me 96 gold');
    expect(game().inventory.gold).toBe(96);
  });

  it('gives a band its captain back', () => {
    useGameStore.setState({ hideouts: captainFallen(game().hideouts, RIVER, 1, true) });
    comesTo(captain());
    says('Pay me 80 gold');
    expect([leaderOf(row()).n, leaderOf(row()).rank]).toEqual([0, 2]);
    expect(notes[0]).toMatch(/ pays 80 gold and is free\. (He|She) will lead the outlaws again\.$/);
    expect(game().chronicle.map(({ kind }) => kind)).toEqual(['ransomed']);
    // (he did not get away: the player let him go for his gold)
    expect(captainOnMap(row())).toMatch(/, who paid you to go free last time\.$/);
  });
});

describe('what becomes of them', () => {
  const houses = (o: object) => { useGameStore.setState(o); comesTo(prisoner(1)); says('I will decide'); return answers(); };

  it('is the player\'s to say: with him, or with one of the houses, but not with that of his house\'s foe', () => {
    const HOME = 'Stay, and live with us.', LEO = 'I will hand you to King Leo.', BULL = 'I will hand you to Cedric.', LATER = 'That is all for now.';
    expect(houses({ alliance: null })).toEqual([HOME, LEO, BULL]);
    expect(houses({ alliance: 'leo' })).toEqual([HOME, LEO, LATER]);
    expect(houses({ alliance: 'cedric' })).toEqual([HOME, BULL, LATER]);
    expect(houses({ alliance: null, defeatedCedric: true })).toEqual([HOME, LEO, LATER]);
    // (whom he will never trust again, he says)
    expect(houses({ alliance: null, defeatedCedric: false, betrayedCedric: true })).toEqual([HOME, LEO, LATER]);
  });

  it.each([['King Leo', 1, 'toLeo', PARTING.leo], ['Cedric', -1, 'toCedric', PARTING.cedric]] as const)('with %s: that house trusts the player more, and more again for a captain', (house, way, kind, parting) => {
    for (const [who, points] of [[prisoner(1), 3], [captain(), 8]] as const) {
      useGameStore.setState({ allegiance: 0 });
      comesTo(who);
      says('I will decide');
      says(`I will hand you to ${house}`);
      expect([game().allegiance, game().prisoners, game().interior]).toEqual([way * points, [], null]);
      expect(notes[0]).toBe(`You handed ${who.name} to ${house}. ${way > 0 ? 'The crown' : 'Cedric'} trusts you more now.`);
      expect(game().chronicle.at(-1)!.kind).toBe(kind);
      expect(folk().at(-1)).toMatchObject({ name: who.name, held: 'bound' });
      expect(called).toHaveBeenLastCalledWith(who.name, parting);
    }
    // (who trusts him as much as they can says nothing: he is told all the same)
    useGameStore.setState({ allegiance: way * 100 });
    comesTo(prisoner(1));
    says('I will decide');
    says(`I will hand you to ${house}`);
    expect(notes).toEqual([`You handed Man 1 to ${house}.`]);
  });

  it('is a home with the player, if there is a bed: under their own name, as they look, from the door of the jail', () => {
    useGameStore.setState({ buildings: [CELL, BED], villagers: [] });
    comesTo(captain());
    says('I will decide');
    says('Stay');
    const { name, look } = captainNo(RIVER, { n: 0, rank: 2 })!, [lives] = game().villagers;
    expect([lives.name, lives.look?.bodyDonor, lives.look?.headDonor, lives.job]).toEqual([name, look.bodyDonor, look.headDonor, 'idle']);
    expect([game().prisoners, folk(), game().interior, called.mock.calls]).toEqual([[], [], null, []]);
    expect(notes).toEqual([`${name} has come to live at your homestead. Give them a job in the roster ({roster}).`]);
    expect(game().chronicle).toMatchObject([{ kind: 'wonOver', name }]);
    expect(leaderOf(row()).n).toBe(0); // (whoever leads the band by now goes on doing so)
  });

  it('is no home without a bed: they stay where they are, and there is the rest to choose from', () => {
    useGameStore.setState({ villagers: [] });
    comesTo(prisoner(1));
    says('I will decide');
    says('Stay');
    expect([talk()!.words, game().prisoners.length, game().interior, game().villagers]).toEqual(['Live here? I would like that. But you have no room for one more. I have counted.', 1, 'cell', []]);
    expect(answers()).toEqual(['I will hand you to King Leo.', 'I will hand you to Cedric.', 'Pay me 15 gold, and you are free.']);
  });

  it('is settled already if the jail has fallen while they talked', () => {
    comesTo(prisoner(1));
    const { gold = 0 } = game().inventory;
    useGameStore.setState({ prisoners: [] });
    says('Pay me');
    expect([talk(), game().inventory.gold ?? 0, folk()]).toEqual([null, gold, []]);
  });

  it('looks the same out of jail as in it', () => {
    comesTo(prisoner(1, { kind: 'royal' }));
    says('Pay me 40 gold');
    expect(folk()[0].look).toEqual({ ...KIND_FIGURE.royal, name: 'Man 1' });
  });
});
