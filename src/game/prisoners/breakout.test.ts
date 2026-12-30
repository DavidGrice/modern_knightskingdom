// More prisoners than places: whether they break out in a night, how they get out, and who can be caught again.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { goes, piece } from '@/testing/foe';
import { begin, game } from '@/testing/session';
import { captainFallen, captainNo, leaderOf } from '../captains';
import { resolveEnemyKill, useEnemyStore, type EnemyData } from '../combat';
import { isBeaten } from '../combat/knockdown';
import { raidActive } from '../directors/state';
import { rollDay } from '../dayRollover';
import { isOpen, stepFolk, useRoad } from '../encounters/folk';
import { worldEnv } from '../env';
import { freshHideouts, hideoutOf } from '../hideouts';
import { rebuildNav } from '../navgrid';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import type { Prisoner } from '../types';
import { bind } from './bind';
import { breakOut, oddsOf } from './breakout';
import { doorOf } from './inmates';
import { ledFolk } from './led';
import { stepPrisoners } from './step';

const CELL = piece('cell', 'oc6094-2', 60, 100), TOWER = piece('tower', 'oc6094b5', 80, 100), RIVER = 'template-03';
let notes: string[] = [];
const prisoner = (id: number, jail: string | null = 'cell', o: Partial<Prisoner> = {}): Prisoner => ({ id, kind: 'bandit', name: `Man ${id}`, band: null, day: 1, jail, ...o });
const held = (many: number, jail = 'cell') => Array.from({ length: many }, (_, i) => prisoner(i + 1, jail));
const foes = () => useEnemyStore.getState().enemies;
const folk = () => useRoad.getState().folk;
const goesOn = (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) { for (const f of folk()) stepFolk(f, 0.05); stepPrisoners(); } };
const row = () => hideoutOf(game().hideouts, RIVER)!;
/** the river band's captain, taken: the next leads it meanwhile */
function captainTaken(id: number): Prisoner {
  const captain = { ...leaderOf(row()), rank: 3 };
  useGameStore.setState({ hideouts: captainFallen(game().hideouts, RIVER, 1, true) });
  return prisoner(id, 'cell', { kind: 'captain', band: RIVER, captain, name: captainNo(RIVER, captain)!.called });
}
/** how many of so many nights somebody gets out */
function nightsOut(many: number, nights = 600): number {
  let out = 0;
  for (let i = 0; i < nights; i++) {
    useGameStore.setState({ prisoners: held(many) });
    rollDay();
    out += Number(!game().prisoners.length);
    useEnemyStore.getState().clear();
  }
  return out / nights;
}
/** the player's blow that is their end, or leaves them lying */
const strikes = (e: EnemyData) => { e.hp = 0; resolveEnemyKill(e, { by: 'melee' }); };

beforeEach(() => {
  for (const heard of ['play', 'playVoice', 'playOnDemand', 'playAt'] as const) vi.spyOn(audio, heard).mockImplementation((() => null) as never);
  notes = [];
  begin({ buildings: [CELL, TOWER], nodes: [], hideouts: freshHideouts(0).map((h) => ({ ...h, strength: 4 })), notify: ((text: string) => { notes.push(text); }) as never });
  useRoad.setState({ folk: [], things: [], talk: null });
  useEnemyStore.getState().clear();
  rebuildNav();
  Object.assign(playerState, { x: 60, z: 90, y: 0, yaw: 0 });
  worldEnv.dayCount = 10;
  return () => { raidActive.current = false; vi.restoreAllMocks(); };
});

describe('a night', () => {
  it('is quiet as long as a jail holds no more than it has room for', () => {
    expect([1, 2].map((many) => nightsOut(many, 60))).toEqual([0, 0]);
    expect([oddsOf(CELL, held(2)), oddsOf(CELL, held(3)), oddsOf(CELL, held(4)), oddsOf(TOWER, held(4, 'tower'))]).toEqual([0, 1 / 3, 1 / 2, 0]);
  });

  it('is the last in there every third time with one too many, and every other with two', () => {
    expect(nightsOut(3)).toBeCloseTo(1 / 3, 1);
    expect(nightsOut(4)).toBeCloseTo(1 / 2, 1);
  });

  it('is the same however often one lives through it', () => {
    const lives = () => { worldEnv.dayCount = 50; return Array.from({ length: 12 }, () => { useGameStore.setState({ prisoners: held(3) }); rollDay(); return game().prisoners.length; }); };
    expect(lives()).toEqual(lives());
  });

  it('has room for one thing at a time: nobody breaks out in the middle of a raid', () => {
    raidActive.current = true;
    expect(nightsOut(4, 60)).toBe(0);
  });

  it('empties one jail, and not the others, though they would have been next', () => {
    const inTower = [7, 8, 9, 10, 11].map((id) => prisoner(id, 'tower')), first = worldEnv.dayCount;
    /** how many are left after each of a hundred nights */
    const left = (prisoners: Prisoner[]) => {
      worldEnv.dayCount = first;
      return Array.from({ length: 100 }, () => { useGameStore.setState({ prisoners }); rollDay(); useEnemyStore.getState().clear(); return game().prisoners.length; });
    };
    const cell = left(held(3)), tower = left(inTower), both = left([...held(3), ...inTower]);
    expect(cell.filter((many, i) => !many && !tower[i]).length).toBeGreaterThan(5);
    expect(both).toEqual(cell.map((many, i) => (!many ? 5 : !tower[i] ? 3 : 8)));
  });

  it('leaves the jail alone in whose room the player is: nobody vanishes before his eyes', () => {
    useGameStore.setState({ interior: 'cell' });
    expect(nightsOut(4, 60)).toBe(0);
    useGameStore.setState({ interior: 'tower' });
    expect(nightsOut(4, 60)).toBeGreaterThan(0.3);
  });
});

describe('whoever breaks out', () => {
  it('comes out by the door, one after the other, and runs for the road as a foe who has had enough', () => {
    useGameStore.setState({ prisoners: held(3) });
    goesOn(0.1);
    expect(folk()).toHaveLength(3);
    breakOut(CELL);
    expect(notes).toEqual(['Man 1, Man 2 and Man 3 broke out of the Jail Cell! Do not let them get away.']);
    expect([game().prisoners, doorOf(CELL), doorOf(TOWER), foes().length, folk().length]).toEqual([[], 1, 0, 0, 3]);
    const came: number[] = [];
    for (let t = 0; t < 8 && doorOf(CELL); t += 0.05) { goesOn(0.05); if (foes().length > came.length) came.push(t); }
    expect([came.length, folk().length, doorOf(CELL)]).toEqual([3, 0, 0]);
    expect(new Set(came).size).toBe(3);
    for (const { mob, raid, world, who, inventory, engine, mountAsset } of foes()) {
      expect([mob.fleeing, raid, world, inventory, engine, mountAsset]).toEqual([true, true, null, {}, undefined, undefined]);
      expect(who!.name).toMatch(/^Man \d$/);
      expect(mob.z).toBeGreaterThan(CELL.z + 1.8);
    }
    expect(game().chronicle.at(-1)).toMatchObject({ kind: 'brokeOut', name: 'Man 1 the Bandit, Man 2 the Bandit and Man 3 the Bandit' });
  });

  it('is out there at once for a player who is in a house or far off, and only told of to one in another world', () => {
    for (const [interior, destination, out] of [['cell', null, 3], [null, null, 3], [null, 'template-05', 0]] as const) {
      useEnemyStore.getState().clear();
      useGameStore.setState({ prisoners: held(3), interior, destination });
      playerState.z = interior ? 90 : 400;
      notes = [];
      breakOut(CELL);
      goesOn(0.1);
      expect([foes().length, game().prisoners.length, folk().length]).toEqual([out, 0, 0]);
      expect(notes).toEqual([out ? expect.stringMatching(/^Man 1, Man 2 and Man 3 broke out of the Jail Cell! /) : 'Word from home: Man 1, Man 2 and Man 3 broke out of the Jail Cell in the night.']);
    }
  });

  it('is gone if the player leaves for another world while they come out', () => {
    useGameStore.setState({ prisoners: held(3) });
    goesOn(0.1);
    breakOut(CELL);
    goesOn(0.2);
    useGameStore.setState({ destination: 'template-05' });
    goesOn(5);
    expect([folk().length, foes().length, doorOf(CELL)]).toEqual([0, 0, 0]);
  });

  it('has a place of their own before the door, or round what is in the way there', () => {
    playerState.z = 400;
    for (const wall of [[], [piece('a', 'stonewall', 78, 103), piece('b', 'stonewall', 82, 103)]]) {
      useEnemyStore.getState().clear();
      useGameStore.setState({ buildings: [CELL, TOWER, ...wall], prisoners: held(5, 'tower') });
      rebuildNav();
      breakOut(TOWER);
      const at = foes().map(({ mob }) => mob);
      expect(at).toHaveLength(5);
      for (const [i, a] of at.entries()) {
        expect(isOpen(null, a.x, a.z)).toBe(true);
        for (const b of at.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.4);
      }
    }
  });

  it('runs beside the others and not inside them, and is gone at the end of the road', () => {
    playerState.z = 400;
    useGameStore.setState({ prisoners: held(4) });
    breakOut(CELL);
    const all = foes().map(goes);
    for (let s = 1; s <= 15; s++) {
      for (let n = 0; n < 32; n++) for (const one of all) one.frames(1);
      const at = all.map(({ mob }) => mob);
      for (const [i, a] of at.entries()) for (const b of at.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `after ${s} s`).toBeGreaterThan(0.7);
    }
    expect(all[0].until(75, () => false)).toBeLessThan(75);
  });

  it('sets up no engine and rides no horse', () => {
    playerState.z = 400;
    useGameStore.setState({ prisoners: [prisoner(1, 'cell', { kind: 'siegeCrew' }), prisoner(2, 'cell', { kind: 'royal' }), { ...captainTaken(3), captain: { ...leaderOf(row()), n: 0, rank: 3, tookShield: true } }] });
    breakOut(CELL);
    expect(foes().map(({ kind, engine, mountAsset }) => [kind, engine, mountAsset])).toEqual([['siegeCrew', undefined, undefined], ['royal', undefined, undefined], ['captain', undefined, undefined]]);
  });

  it('is the same prisoner again if beaten and bound on the way: their name, and what they have told already', () => {
    playerState.z = 400;
    useGameStore.setState({ prisoners: [prisoner(1, 'cell', { kind: 'caster', band: RIVER, name: 'Thea', told: true }), ...held(3).slice(1)] });
    breakOut(CELL);
    const thea = foes()[0];
    Object.assign(playerState, { x: thea.mob.x, z: thea.mob.z - 1.5 });
    strikes(thea);
    expect(isBeaten(thea)).toBe(true);
    bind();
    expect(game().prisoners).toEqual([{ id: 1, kind: 'caster', name: 'Thea', band: RIVER, told: true, day: 10, jail: null }]);
    expect([ledFolk()!.name, foes().length]).toEqual(['Thea', 2]);
  });
});

describe('a captain who breaks out', () => {
  it('leads the band again as before, and costs it nothing more if caught once more', () => {
    playerState.z = 400;
    useGameStore.setState({ prisoners: [captainTaken(1), ...held(3).slice(1)] });
    expect(leaderOf(row()).n).toBe(1);
    breakOut(CELL);
    const { called } = captainNo(RIVER, { n: 0, rank: 3 })!;
    expect(notes).toEqual([`${called}, Man 2 and Man 3 broke out of the Jail Cell! Do not let them get away. ${called} will lead the outlaws again.`]);
    expect([leaderOf(row()).n, leaderOf(row()).rank]).toEqual([0, 3]);
    expect(game().chronicle.map(({ kind }) => kind)).toEqual(['brokeOut']);
    const [captain] = foes(), { strength } = row(), { armory } = game();
    expect([captain.leads, captain.who!.name]).toEqual([RIVER, called]);
    Object.assign(playerState, { x: captain.mob.x, z: captain.mob.z - 1.5 });
    strikes(captain);
    bind();
    expect(game().prisoners).toMatchObject([{ kind: 'captain', band: RIVER, captain: { n: 0, rank: 3 }, jail: null }]);
    expect([row().strength, leaderOf(row()).n]).toEqual([strength, 1]);
    // (nor has he another weapon to leave)
    expect([game().armory, notes.at(-2)]).toEqual([armory, 'The outlaws have lost their captain. Somebody else will lead them.']);
  });

  it('is a captain without a band, if that has fought under somebody else by then', () => {
    playerState.z = 400;
    const captain = captainTaken(1);
    useGameStore.setState({
      prisoners: [captain, ...held(3).slice(1)], hideouts: game().hideouts.map((h) => (h.destination === RIVER ? { ...h, captain: { ...h.captain!, deed: 'won' } } : h)),
    });
    breakOut(CELL);
    const [e] = foes();
    expect([e.leads, e.who!.name, leaderOf(row()).n]).toEqual([undefined, captain.name, 1]);
    Object.assign(playerState, { x: e.mob.x, z: e.mob.z - 1.5 });
    strikes(e);
    bind();
    expect(game().prisoners).toMatchObject([{ kind: 'captain', name: captain.name, captain: captain.captain }]);
    expect(leaderOf(row()).n).toBe(1);
  });
});
