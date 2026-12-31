// Where the people of the living chessboard stand and go, and who they are.
import { describe, expect, it } from 'vitest';
import { begin } from '@/testing/session';
import { BOARD_UP, METRES } from '../gardens/plan';
import { roomFor, within } from '../solidGeometry';
import { solidsIn } from '../solids';
import { BOARD_AT } from './board';
import { newMatch } from './match';
import { DRESSES, nameOfPiece } from './people';
import { kindAtHome } from './scenes';
import { asideOf, cornerBeyond, floorAt, homeOf, middleOf, passedBy, SIDE, sideOf, wayBack, wayHome, wayOff, wayRound, type Spot } from './squares';

const EVERYBODY = newMatch().men.map(({ id }) => id), TAKEN = EVERYBODY.filter((who) => !/e[18]$/.test(who)), SQUARES = Array.from({ length: 64 }, (_, i) => 'abcdefgh'[i % 8] + (1 + Math.floor(i / 8)));
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
/** how near a way comes to a spot */
function passes(way: readonly Spot[], at: Spot): number {
  return Math.min(...way.slice(1).map((b, i) => {
    const a = way[i], [dx, dz] = [b.x - a.x, b.z - a.z], long = dx * dx + dz * dz, t = long ? Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.z - a.z) * dz) / long)) : 0;
    return far(at, { x: a.x + dx * t, z: a.z + dz * t });
  }));
}
const roomOf = (who: string): number => (/[abgh][18]$/.test(who) ? 1 : 0.35);
/** whether there is room for them in the gardens all along a way, between the benches and the hedges */
function isClear(way: readonly Spot[], who: string): boolean {
  const r = roomOf(who);
  return way.slice(1).every((b, i) => {
    const a = way[i], steps = Math.max(1, Math.ceil(far(a, b) / 0.25));
    return Array.from({ length: steps + 1 }, (_, n) => n / steps).every((t) => {
      // (the board lies a step above the court)
      const [x, z] = [BOARD_AT.x + a.x + (b.x - a.x) * t, BOARD_AT.z + a.z + (b.z - a.z) * t], low = BOARD_UP * METRES.plate + 0.05;
      return roomFor(within(solidsIn('queens-gardens'), x, z, 2), [], x, z, { r, low, high: low + 1.7 });
    });
  });
}

describe('beside the board', () => {
  it('there is a spot for everybody who can be taken, clear of the others and of all that stands in the gardens', () => {
    begin({ destination: 'queens-gardens' });
    TAKEN.forEach((who, i) => {
      const at = asideOf(who);
      expect(Math.abs(at.x), who).toBeGreaterThan(4 * SIDE + roomOf(who));
      expect(Math.sign(at.x), who).toBe(sideOf(who) === 'white' ? -1 : 1);
      for (const other of TAKEN.slice(0, i)) expect(far(at, asideOf(other)), `${who} and ${other}`).toBeGreaterThan(roomOf(who) + roomOf(other));
      expect(isClear([at, at], who), who).toBe(true);
    });
  });
});

describe('the ways of those who do not play on', () => {
  it('lead between those who stand on their squares, off the board and back to it, and round it where nothing stands', () => {
    begin({ destination: 'queens-gardens' });
    const on = (way: readonly Spot[], squares: readonly string[], who: string) => squares.filter((square) => passes(way, middleOf(square)) < SIDE / 2 - 0.01).map((square) => `${who} over ${square}`);
    const found: string[] = [];
    for (const who of EVERYBODY) {
      const home = homeOf(who), at = middleOf(home);
      for (const square of SQUARES) {
        const from = middleOf(square), off = wayOff(from, who), back = wayHome(from, who);
        expect(off.at(-1)).toEqual(asideOf(who));
        expect(back.at(-1)).toEqual(at);
        found.push(...on([from, ...off], SQUARES.filter((s) => s !== square), who), ...on([from, ...back], SQUARES.filter((s) => s !== square && s !== home), who));
      }
      const back = [asideOf(who), ...wayBack(who)], off = [at, ...wayOff(at, who)];
      expect(back.at(-1)).toEqual(at);
      found.push(...on(back, SQUARES.filter((s) => s !== home), who));
      if (!TAKEN.includes(who)) continue; // (a king is never taken, and only goes home)
      if (!isClear(back, who)) found.push(`${who} cannot get back`);
      if (!isClear(off, who)) found.push(`${who} cannot get off`);
    }
    expect(found).toEqual([]);
  });

  it('take a tower round behind its own king, still on the board', () => {
    const [from, to] = [middleOf('h1'), middleOf('f1')], way = [from, ...wayRound(from, to)];
    expect(way.at(-1)).toEqual(to);
    expect(passes(way, middleOf('g1'))).toBeGreaterThan(1.4);
    for (const { z } of way) expect(floorAt({ x: 0, z })).toBe(BOARD_UP * METRES.plate);
  });
});

describe('on the board', () => {
  it('who is struck down comes to lie between the squares, whichever way the blow was', () => {
    for (const [dx, dz] of [[0, -1], [1, 0], [-1, 1], [2, 1], [0, 0]]) {
      const lies = cornerBeyond(middleOf('d5'), dx, dz, 'black d7');
      for (const square of SQUARES) expect(far(lies, middleOf(square))).toBeGreaterThan(SIDE * 0.7);
    }
  });

  it('a rider passes close by two squares', () => {
    expect(passedBy('g1', 'f3').sort()).toEqual(['f2', 'g2']);
    expect(passedBy('b1', 'd2').sort()).toEqual(['c1', 'c2']);
  });
});

describe('the people', () => {
  it('have a name each, and the clothes of what they are: no two kinds of piece and no two sides look alike', () => {
    expect(new Set(EVERYBODY.map(nameOfPiece)).size).toBe(32);
    const looks = Object.values(DRESSES).flatMap((side) => Object.values(side));
    expect(new Set(looks.map(({ look, arms, horse, tower }) => JSON.stringify([{ ...look, name: '' }, arms, horse, tower]))).size).toBe(12);
    expect(['white a1', 'black b8', 'white c1', 'black d8', 'black e8', 'white h2'].map((who) => kindAtHome(homeOf(who)))).toEqual(['rook', 'knight', 'bishop', 'queen', 'king', 'pawn']);
  });
});
