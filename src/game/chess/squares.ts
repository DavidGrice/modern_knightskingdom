// Where on the living chessboard somebody stands, and which ways they go: in metres from the middle of the board, x to the
// east and z to the south. White is at home in the south and black in the north.
//
// Whoever moves goes straight, for the rules see to it that nobody is in the way. Everybody else keeps to the lines between
// the squares, where there is room for one between two who stand there, and off the board to two lanes round it: one for those
// who go east or come back, and one outside of it for the others, so that nobody meets anybody head on.
import { BOARD_UP, METRES, SQUARE, WALK } from '../gardens/plan';
import { NORTH, SOUTH } from '../facing';
import type { Side } from './position';

export interface Spot { x: number; z: number }

/** a side of a square (metres) */
export const SIDE = SQUARE * METRES.stud;
const HALF = SIDE / 2, EDGE = 4 * SIDE, STUD = METRES.stud;
/** the two lanes, and where those stand who have been taken: on foot, and with a horse or a tower, for which there is room between
 *  the benches */
const LANES = [EDGE + 2 * STUD, EDGE + 4.5 * STUD], ON_FOOT = EDGE + 7.5 * STUD, BIG = EDGE + 10 * STUD;

/** which way each side looks, where it is at home (along z), and on which side of the board those of it wait who have been taken */
export const AHEAD: Readonly<Record<Side, number>> = { white: NORTH, black: SOUTH };
const HOME = { white: 1, black: -1 }, ASIDE = { white: -1, black: 1 };

export const middleOf = (square: string): Spot => ({ x: (square.charCodeAt(0) - 97 - 3.5) * SIDE, z: (4.5 - Number(square[1])) * SIDE });

/** how high the ground is there, over the lawn: the board lies a plate above the court round it */
export const floorAt = ({ x, z }: Spot): number => (Math.max(Math.abs(x), Math.abs(z)) <= LANES[0] ? BOARD_UP : WALK) * METRES.plate;

const partsOf = (who: string): [side: Side, home: string] => who.split(' ') as [Side, string];
export const sideOf = (who: string): Side => partsOf(who)[0];
/** the square they start from */
export const homeOf = (who: string): string => partsOf(who)[1];

/** along the board's side, in studs: the horses and towers between the benches, and the others in between */
const BIG_AT = { a: -22.5, b: -7.5, g: 7.5, h: 22.5 }, OTHERS_AT = [-28.5, -18, -15, -12, -3, 0, 3, 12, 15, 18, 28.5];
/** Where somebody waits for the end of the game who has been taken: a spot of their own, from which they look on. (A king never is.) */
export function asideOf(who: string): Spot {
  const [side, home] = partsOf(who), file = home[0], isBack = home[1] === '1' || home[1] === '8';
  if (isBack && file in BIG_AT) return { x: ASIDE[side] * BIG, z: BIG_AT[file as keyof typeof BIG_AT] * STUD };
  const place = isBack ? 8 + 'cdf'.indexOf(file) : file.charCodeAt(0) - 97;
  return { x: ASIDE[side] * ON_FOOT, z: OTHERS_AT[place] * STUD };
}
/** ...the way they look there */
export const looksOn = (who: string): number => (sideOf(who) === 'white' ? -Math.PI / 2 : Math.PI / 2);

/** the line between two squares that is nearest to `at`, or of two that are as near the one `towards` */
const lineBy = (at: number, towards: number): number => SIDE * Math.round(at / SIDE + Math.sign(towards) / 4);
/** the lane somebody takes who goes from `from` to `to` along the edge at home: those who go east have the inner one */
const laneTo = (from: number, to: number): number => LANES[to > from ? 0 : 1];

/** from anywhere on the board to the edge where they are at home, along a line between the squares, to go on from there to `x` */
function toTheEdge(from: Spot, who: string, x: number): Spot[] {
  const home = HOME[sideOf(who)], line = lineBy(from.x, x - from.x || ASIDE[sideOf(who)]);
  return [{ x: line, z: lineBy(from.z, home) }, { x: line, z: home * laneTo(line, x) }];
}
/** ...and from `x` on that edge to the square they start from */
function fromTheEdge(x: number, who: string): Spot[] {
  const [side, square] = partsOf(who), at = middleOf(square), home = HOME[side], isBack = Math.abs(at.z) > 3 * SIDE;
  // a pawn goes in between two of those who stand behind him
  const line = isBack ? at.x : lineBy(at.x, x - at.x), way = [{ x: line, z: home * laneTo(x, line) }];
  return [...way, ...(isBack ? [] : [{ x: line, z: home * 3 * SIDE }]), at];
}

/** the way off the board, to where they wait */
export function wayOff(from: Spot, who: string): Spot[] {
  const to = asideOf(who), out = Math.sign(to.x) * LANES[1], way = toTheEdge(from, who, out);
  return [...way, { x: out, z: way[1].z }, { x: out, z: to.z }, to];
}
/** ...and from there to the square they start from */
export function wayBack(who: string): Spot[] {
  const from = asideOf(who), x = Math.sign(from.x) * LANES[0], way = fromTheEdge(x, who);
  return [{ x, z: from.z }, { x, z: way[0].z }, ...way];
}
/** the way home from another square */
export function wayHome(from: Spot, who: string): Spot[] {
  const { x } = middleOf(homeOf(who)), out = toTheEdge(from, who, x);
  return [...out, ...fromTheEdge(out[1].x, who)];
}
/** behind their own rank, for the tower that comes along as the king castles */
export const wayRound = (from: Spot, to: Spot): Spot[] => [from, to].map(({ x, z }) => ({ x, z: Math.sign(z) * LANES[0] })).concat(to);

/** the corner of a square where somebody comes to lie who stood in the middle of it and is struck along (dx, dz): there nobody
 *  stands */
export function cornerBeyond({ x, z }: Spot, dx: number, dz: number, who: string): Spot {
  const side = (d: number, else_: number) => HALF * (Math.abs(d) > 0.1 ? Math.sign(d) : else_);
  return { x: x + side(dx, ASIDE[sideOf(who)]), z: z + side(dz, HOME[sideOf(who)]) };
}

/** the two squares a knight passes close by if he rides straight to where he goes */
export function passedBy(from: string, to: string): string[] {
  const [f, r, tf, tr] = [from.charCodeAt(0), Number(from[1]), to.charCodeAt(0), Number(to[1])];
  const name = (file: number, row: number) => String.fromCharCode(file) + row;
  return Math.abs(tf - f) === 2 ? [name((f + tf) / 2, r), name((f + tf) / 2, tr)] : [name(f, (r + tr) / 2), name(tf, (r + tr) / 2)];
}
