// Whom a defender fights. (What each order made him do before there were marks, step by step, is in Defenders.test.ts.)
import { beforeEach, describe, expect, it } from 'vitest';
import { begin } from '@/testing/session';
import { foe } from '@/testing/foes';
import { gameClock } from './clock';
import { foesIn, useEnemyStore, type EnemyData } from './combat';
import { COMBAT, PERCEPTION } from '@/ai/config';
import { defenderFoe, MARK_REACH, type Watch } from './defenderTarget';
import { clearMarks, markFoes, scoutMark } from './markedFoes';

const HERE = { x: 0, z: 0 }, PLAYER = { x: 0, z: 60 };
const fights = (watch: Partial<Watch> = {}): EnemyData | null => (
  defenderFoe(foesIn(null), { order: 'patrol', rally: null, me: HERE, player: PLAYER, range: 1.8, posted: false, bow: false, ...watch })
);
const mark = (focus: EnemyData | null, ...others: EnemyData[]) => {
  markFoes([...others, ...(focus ? [focus] : [])].map(({ id }) => ({ id, far: 0 })), focus?.id ?? null);
  gameClock.advance(1);
};

beforeEach(() => {
  begin();
  useEnemyStore.getState().clear();
  clearMarks();
});

describe('with nobody marked', () => {
  it('he goes by his order alone', () => {
    const near = foe(0, 10), far = foe(0, 25), atThePlayer = foe(0, 58);
    expect([fights(), fights({ order: 'attack' }), fights({ order: 'follow' })]).toEqual([near, atThePlayer, atThePlayer]);
    near.mob.state = 'dying';
    expect([fights(), fights({ order: 'scout' })]).toEqual([null, far]);
    expect(fights({ order: 'rally', rally: { x: 0, z: 27 } })).toBe(far);
    scoutMark(atThePlayer.id); // (that is for the player's eyes)
    gameClock.advance(1);
    expect(fights({ order: 'scout' })).toBe(far);
  });
});

describe('with some marked', () => {
  it('on his rounds, scouting or following he goes for these first, some way off, and for the one the player looked at before all', () => {
    const near = foe(0, 5), marked = foe(0, 20), focus = foe(0, 38), beyond = foe(0, 45);
    mark(focus, marked, beyond);
    for (const order of ['patrol', 'scout', 'follow', 'rally'] as const) expect(fights({ order })).toBe(focus);
    focus.mob.z = 41;
    expect(fights()).toBe(marked);
    marked.mob.state = 'dying';
    expect(fights()).toBe(near);
  });

  it('on the order to attack, however far off they are', () => {
    const atThePlayer = foe(0, 58), marked = foe(0, -70), other = foe(90, 0);
    mark(null, marked, other);
    expect(fights({ order: 'attack' })).toBe(marked);
    mark(other);
    expect(fights({ order: 'attack' })).toBe(other);
    clearMarks();
    expect(fights({ order: 'attack' })).toBe(atThePlayer);
  });

  it('holding a rally, only one who comes within reach of it', () => {
    const rally = { x: 0, z: 30 }, near = foe(0, 31), marked = foe(0, 33), out = foe(0, 34);
    mark(out, marked);
    expect(fights({ order: 'rally', rally })).toBe(marked);
    marked.mob.z = 35;
    expect(fights({ order: 'rally', rally })).toBe(near);
    expect(fights({ order: 'rally', rally, range: 16, bow: true })).toBe(out);
  });

  it('with a post to hold, only one whom he would fight anyway: the player calls nobody down off a wall', () => {
    const near = foe(0, 6), marked = foe(0, 18), focus = foe(0, 30);
    mark(focus, marked);
    const posted = true;
    expect([fights({ posted, bow: true, range: 16 }), fights({ posted, bow: true, range: 22 }), fights({ posted })]).toEqual([near, marked, marked]);
    expect(fights({ bow: true, range: 16 })).toBe(focus);
  });

  it('he goes as far as the others know of it; and Tam not quite so far, or he would be sent out for somebody he then loses', () => {
    expect([PERCEPTION.marks.range, COMBAT.engageCompanion.markLeashDistance < MARK_REACH]).toEqual([MARK_REACH, true]);
  });
});
