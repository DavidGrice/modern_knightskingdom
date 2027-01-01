import { describe, expect, it } from 'vitest';
import { PIECES, type PieceId } from '../data/music';
import { CHALLENGE_DESTINATIONS, OWN_DESTINATIONS, WORLD_DESTINATIONS } from '../data/worlds';
import { isFight, pieceFor, type Foe, type Moment } from './score';

const ATHOME: Moment = { destination: null, outInTheCountry: false, room: null, under: false, night: false, feast: false, fight: false };
const nowhere = () => false;
const at = (now: Partial<Moment>, settled: (world: string) => boolean = nowhere): PieceId => pieceFor({ ...ATHOME, ...now }, settled);

describe('the piece that goes with the moment', () => {
  it('has one of its own for the homestead, the open country and the night', () => {
    expect([at({}), at({ outInTheCountry: true }), at({ night: true }), at({ outInTheCountry: true, night: true })]).toEqual(['home', 'road', 'night', 'night']);
  });

  it('by day, for every place there is', () => {
    const heard = Object.fromEntries([...WORLD_DESTINATIONS, ...OWN_DESTINATIONS, ...CHALLENGE_DESTINATIONS].map(({ id, name }) => [name, at({ destination: id })]));
    expect(heard).toEqual({
      "The King's Approach": 'hall', 'The Tourney Grounds': 'feast', 'The River Landing': 'road', 'The Siege Camp': 'road', 'The Rival Castle': 'dark',
      'The Sister Keep': 'road', 'The Frozen Pass': 'road', 'The Old Ruins': 'road', 'The Far Meadow': 'road',
      "The Queen's Gardens": 'hall', 'The Jewel Deeps': 'road', "Builders' Field": 'road', 'The Barrow Moor': 'dark', 'The Hollow Wood': 'road',
      'The Amber Coast': 'road', 'The Lantern Harbor': 'feast', 'The Ember Isle': 'dark',
      'Challenge Ground I': 'road', 'Challenge Ground II': 'road', 'Challenge Ground III': 'road', 'Challenge Ground IV': 'road', 'Challenge Ground V': 'road', 'Challenge Ground VI': 'road',
    });
    expect([at({ destination: 'dungeon' }), at({ destination: 'arena' })]).toEqual(['dark', 'dark']);
  });

  it('by night is the night\'s, but where it is always dark or always merry', () => {
    const night = (destination: string) => at({ destination, night: true });
    expect([night('template-01'), night('template-07'), night('lantern-harbor'), night('barrow-moor')]).toEqual(['night', 'night', 'feast', 'dark']);
  });

  it('is home\'s in a settlement of one\'s own', () => {
    const settled = (world: string) => world === 'template-08';
    expect([at({ destination: 'template-08' }, settled), at({ destination: 'template-07' }, settled)]).toEqual(['home', 'road']);
  });

  it('follows one indoors, but into the great hall and the tavern, and under the ground', () => {
    expect([at({ room: 'keep', night: true }), at({ room: 'tavern' }), at({ room: 'hut' }), at({ room: 'hut', night: true })]).toEqual(['hall', 'feast', 'home', 'night']);
    expect(at({ destination: 'jewel-deeps', under: true })).toBe('dark');
  });

  it('gives way to a feast, and everything to a fight', () => {
    expect([at({ feast: true, night: true }), at({ feast: true, fight: true }), at({ room: 'keep', fight: true })]).toEqual(['feast', 'battle', 'battle']);
  });

  it('is one of those there are', () => {
    expect(Object.keys(PIECES)).toEqual(['title', 'home', 'night', 'road', 'battle', 'hall', 'feast', 'dark']);
  });
});

describe('a fight', () => {
  const foe = (more: Partial<Omit<Foe, 'mob'>> & { mob?: Partial<Foe['mob']> } = {}): Foe => ({ kind: 'bandit', hp: 8, ...more, mob: { x: 5, z: 0, state: 'chase', ...more.mob } });
  const fight = (foes: Foe[], begun = false) => isFight(foes, { x: 0, z: 0 }, begun);

  it('takes three who come for one, or a leader', () => {
    expect([fight([]), fight([foe()]), fight([foe(), foe()]), fight([foe(), foe({ mob: { state: 'attack' } }), foe({ mob: { state: 'climbing' } })])]).toEqual([false, false, false, true]);
    expect([fight([foe({ kind: 'captain' })]), fight([foe({ kind: 'cedric' })]), fight([foe({ kind: 'royal' })])]).toEqual([true, true, false]);
  });

  it('in a raid goes on for as long as one of them does', () => {
    expect([fight([foe()], true), fight([], true)]).toEqual([true, false]);
  });

  it('is not with whoever wanders about, runs away, is beaten or is far off', () => {
    const idle = [foe({ mob: { state: 'wander' } }), foe({ mob: { fleeing: true } }), foe({ mob: { knock: { lies: 4 } } }), foe({ hp: 0 }), foe({ mob: { state: 'dying' } }), foe({ mob: { x: 46 } })];
    expect(idle.map((one) => fight([one], true))).toEqual(idle.map(() => false));
  });
});
