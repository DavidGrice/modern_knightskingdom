// The places the game has laid itself of bricks, as a map has them: what is seen there from straight above, and what is not given away.
import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { kindNumber, pieceOf, type LandKind } from '@/lib/land';
import { plate } from '@/testing/ground';
import { STUD } from '../brickwork/blocks';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { landAt } from '../deeps/land';
import { BRIDGE, CHAMBERS, heightOf, TOWER } from '../deeps/plan';
import { SIDE } from '../gardens/maze';
import { BOARD, MAZE, SQUARE } from '../gardens/plan';
import { mountGround, unmountGround } from '../ground';
import { ownLand } from './ownPlaces';

afterEach(() => { unmountGround(); });
/** such a land, all of what it is made of, and what it is at a spot that is told in studs from the middle of the place */
function asker(place: string, beneath = false) {
  const land = ownLand(place, beneath)!, { origin } = WORLD_DESTINATION_BY_ID[place], piece = pieceOf(land, { minX: origin.x - 100, maxX: origin.x + 100, minZ: origin.z - 100, maxZ: origin.z + 100 });
  return { land, kinds: piece.kinds, at: (x: number, z: number): LandKind => piece.kindAt(origin.x + x * STUD, origin.z + z * STUD) };
}

describe("the Queen's Gardens on a map", () => {
  const { land, kinds, at } = asker('queens-gardens');

  it('have their maze as one square of hedge: the way through it is for whoever walks it', () => {
    for (let x = 1; x < SIDE; x += 3) for (let z = 1; z < SIDE; z += 3) expect(at(MAZE.x - SIDE / 2 + x, MAZE.z - SIDE / 2 + z)).toBe('hedge');
  });

  it('have hedges and walks, water, and the squares of the great chessboard', () => {
    expect(kinds).toEqual(expect.arrayContaining(['grass', 'hedge', 'floor', 'water', 'rock']));
    const row = (z: number) => [0, 1, 2, 3, 4, 5, 6, 7].map((n) => at(BOARD.x + (n - 3.5) * SQUARE, BOARD.z + (z - 3.5) * SQUARE));
    expect(new Set(row(0)).size).toBe(2);
    expect(row(0)).toEqual(row(2));
    expect(row(1)).toEqual([...row(0)].reverse());
  });

  it('go over into the lawn at their edge, with woods on it and one way in, from the south', () => {
    const { origin } = WORLD_DESTINATION_BY_ID['queens-gardens'];
    expect([land.beyond, land.trees.length > 20, land.ways.length]).toEqual(['grass', true, 1]);
    const { line } = land.ways[0];
    expect(line.at(-1)![1]).toBeGreaterThan(line[0][1] + 20);
    expect(line[0][1]).toBeGreaterThan(origin.z);
  });
});

describe('the Jewel Deeps on a map', () => {
  it('are a quarry in the hills to whoever is in the open, with the tower that winds up what the mine gives', () => {
    const { land } = asker('jewel-deeps'), { origin } = WORLD_DESTINATION_BY_ID['jewel-deeps'];
    expect([land.beyond, land.ways.length, land.built.map(({ kind }) => kind).sort()]).toEqual(['grass', 2, ['house', 'tent', 'tower']]);
    const tower = land.built.find(({ kind }) => kind === 'tower')!;
    expect([(tower.x - origin.x) / STUD, (tower.z - origin.z) / STUD, tower.halfX, tower.halfZ].map((n) => Math.round(n * 100) / 100)).toEqual([TOWER.x, TOWER.z, 2.8, 2.8]);
    expect(land.trees.length).toBeGreaterThan(20);
  });

  it('show nothing on the grass of what lies under it: of the turning of the mine, behind its mouth, there is no trace', () => {
    const { at } = asker('jewel-deeps'), { turning } = CHAMBERS;
    for (let x = -10; x <= 10; x += 2) {
      for (let z = -9; z <= 9; z += 2) {
        expect(landAt(turning.x + x, turning.z + z)).toBeGreaterThan(heightOf(turning.high) + 3); // (that is how much grass lies over it)
        expect(at(turning.x + x, turning.z + z)).toBe('grass');
      }
    }
    expect([at(0, 30), at(60, 20)]).toEqual(['earth', 'ochre']); // (the floor of the quarry, and its side)
  });

  it('are a mine to whoever is down there: its chambers, its lake with the bridge over it, and rock all round', () => {
    const { land, at } = asker('jewel-deeps', true), { lake } = CHAMBERS;
    expect([land.beyond, land.trees, land.ways, land.built.map(({ kind }) => kind)]).toEqual(['rock', [], [], BRIDGE.map(() => 'bridge')]);
    expect(at(-110, -240)).toBe('rock');
    const round = Array.from({ length: 21 * 21 }, (_, n) => at(lake.x + (n % 21) * 2 - 20, lake.z + Math.floor(n / 21) * 2 - 20));
    expect(new Set(round)).toEqual(new Set(['water', 'earth', ...(round.includes('rock') ? ['rock'] : [])]));
    const { diamond } = CHAMBERS;
    expect(at(diamond.x, diamond.z)).toBe('earth'); // (which lies lower than the lake)
    // the mountain over it has heights of its own, which are not those of the mine
    mountGround('jewel-deeps', new THREE.Group().add(plate(8500, -20, 1000, 40)), new THREE.Group().add(plate(8500, 10, 1000, 60)));
    expect([ownLand('jewel-deeps', true)!.relief, ownLand('jewel-deeps', false)!.relief?.heights.includes(10)]).toEqual([undefined, true]);
  });
});

it('one can walk through the mine on its map: down every flight of stairs, and round the lake or over it', () => {
  const { land } = asker('jewel-deeps', true), { origin } = WORLD_DESTINATION_BY_ID['jewel-deeps'], { cols, kinds, x0, z0 } = land.grid!;
  const stud = (x: number, z: number) => Math.round((origin.z + (z + 0.5) * STUD - z0) / STUD) * cols + Math.round((origin.x + (x + 0.5) * STUD - x0) / STUD);
  const open = new Uint8Array(kinds.length).map((_, n) => Number(kinds[n] === kindNumber('earth')));
  for (const { x, z, w, d } of BRIDGE) for (let i = 0; i < w * d; i++) open[stud(x + (i % w), z + Math.floor(i / w))] = 1;
  const { hall, lake, ...others } = CHAMBERS, been = new Set([stud(hall.x, hall.z)]);
  for (const n of been) for (const next of [n - 1, n + 1, n - cols, n + cols]) if (open[next]) been.add(next);
  for (const [name, { x, z }] of Object.entries(others)) expect([name, been.has(stud(x, z))]).toEqual([name, true]);
  expect(been.has(stud(lake.x, lake.z))).toBe(true); // (its island)
});

it('no other place has such a map', () => {
  expect([ownLand('template-01', false), ownLand('challenge-1', false)]).toEqual([null, null]);
});
