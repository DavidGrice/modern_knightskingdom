import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/rng';
import { CAPTAINS } from '../data/captains';
import { BUILDABLES, isJail } from '../data/buildables';
import { KIND_FIGURE } from '../data/enemies';
import { NPCS } from '../data/npcs';
import { VILLAGER_NAMES } from '../data/villagers';
import { somebody } from '../encounters/people';
import type { PlacedBuilding, Prisoner } from '../types';
import { BINDABLE, hasRoom, jailsOf, ledOne, lookOf, nameFor, placesIn, toldOf, wordsFor } from './rules';

const RIVER = 'template-03';
const prisoner = (o: Partial<Prisoner> = {}): Prisoner => ({ id: 1, kind: 'bandit', name: 'Rafe', band: RIVER, day: 4, jail: null, ...o });
const piece = (id: string, type: string, o: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type, x: 0, z: 0, rot: 0, built: 1, ...o });
const CELL = 'oc6094-2', RICHARDS = 'c6_jail', TOWER = 'oc6094b5';

describe('the jails', () => {
  it('are pieces one can build, and hold two, four and three', () => {
    expect(BUILDABLES.filter(({ id, onlyAt }) => isJail(id) && !onlyAt).map(({ id, name }) => [name, placesIn(id)]).sort()).toEqual([['Jail Cell', 2], ['Jail Tower', 4], ["Richard's Jail", 3]]);
  });

  it('count at home, and once they are finished', () => {
    const stand = [piece('a', CELL), piece('b', TOWER, { built: 0.5 }), piece('c', RICHARDS, { world: RIVER }), piece('d', 'house')];
    expect(jailsOf(stand).map(({ id }) => id)).toEqual(['a']);
  });

  it('have room while one of them has', () => {
    const jails = [piece('a', CELL), piece('b', RICHARDS)], inJail = (jail: string, many: number) => Array.from({ length: many }, (_, i) => prisoner({ id: i, jail }));
    expect(hasRoom(jails, [...inJail('a', 2), ...inJail('b', 2)])).toBe(true);
    expect(hasRoom(jails, [...inJail('a', 2), ...inJail('b', 3)])).toBe(false);
    expect(hasRoom([], [])).toBe(false);
  });
});

describe('a prisoner', () => {
  it('is led until they are in a jail', () => {
    const led = prisoner({ id: 2 });
    expect(ledOne([prisoner({ jail: 'a' }), led])).toBe(led);
    expect(ledOne([prisoner({ jail: 'a' })])).toBeNull();
  });

  it('gets a name that nobody else in the game goes by, nor another prisoner', () => {
    const rnd = mulberry32(1), met = Array.from({ length: 400 }, () => somebody(rnd).name);
    const taken: Prisoner[] = [], used = [...met, ...VILLAGER_NAMES, ...NPCS.map(({ name }) => name), ...Object.values(CAPTAINS).flat().map(({ name }) => name)].flatMap((name) => name.split(' '));
    for (let i = 0; i < 18; i++) {
      const kind = i < 12 ? 'bandit' as const : 'caster' as const, name = nameFor(kind, taken, i * 3);
      expect(taken.map((p) => p.name), `the ${i}th`).not.toContain(name);
      expect(used).not.toContain(name);
      taken.push(prisoner({ kind, name }));
    }
    expect(nameFor('bandit', taken, 7), 'when all names are taken, one comes round again').toMatch(/^[A-Z]/);
  });

  it('is told of by what they are, a captain by their title, and as a woman or a man', () => {
    expect(toldOf(prisoner())).toBe('Rafe the Bandit');
    expect(toldOf(prisoner({ kind: 'captain', name: 'Captain Ulf Longtooth', captain: { n: 0, rank: 1 } }))).toBe('Captain Ulf Longtooth');
    expect([wordsFor(prisoner()).them, wordsFor(prisoner({ kind: 'caster' })).them]).toEqual(['him', 'her']);
    expect(wordsFor(prisoner({ kind: 'captain', captain: { n: CAPTAINS.reed_wolves.findIndex((c) => c.woman), rank: 1 } })).them).toBe('her');
  });

  it('looks as they did in the fight', () => {
    expect(lookOf(prisoner())).toEqual({ ...KIND_FIGURE.bandit, name: 'Rafe' });
    const captain = lookOf(prisoner({ kind: 'captain', name: 'Captain Ulf Longtooth', captain: { n: 0, rank: 1 } }));
    expect(captain).toEqual(CAPTAINS.reed_wolves[0].look);
  });

  it('is nobody with a story of their own, no rider and no bones', () => {
    for (const kind of ['gilbert', 'cedric', 'storm', 'skeleton', 'mountedRaider'] as const) expect(BINDABLE.has(kind as never), kind).toBe(false);
  });
});
