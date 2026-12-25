// What stands on what: a load puts whatever stood on a piece back on top of it, though the piece is taller or lower by now.
import { afterEach, describe, expect, it } from 'vitest';
import { BUILDABLES, BUILDABLE_BY_ID, footprintsMeet, heightOf, sizeFor } from './data/buildables';
import { restacked, sizesOf } from './stacks';
import { useGameStore } from './store/gameStore';
import type { CharacterConfig, PlacedBuilding, SaveGame, Size } from './types';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const BRICK = 'gen_26_l300300', WALL = 'stonewall';
const [BARREL_TOP, BRICK_TOP] = [heightOf('barrel'), heightOf(BRICK)];
const piece = (id: string, type: string, x: number, z: number, y?: number, more: Partial<PlacedBuilding> = {}): PlacedBuilding =>
  ({ id, type, x, z, rot: 0, built: 1, world: null, ...(y !== undefined && { y }), ...more });
const heights = (pieces: PlacedBuilding[]) => Object.fromEntries(pieces.map((b) => [b.id, b.y === undefined ? undefined : +b.y.toFixed(4)]));
/** the barrel as it used to be: a metre each way */
const WERE: Record<string, Size> = { barrel: [1, 1, 1] };

describe('the sizes of the pieces of a save', () => {
  it('are those of each type that stands in it, once, and of nothing the game does not know', () => {
    expect(sizesOf([piece('a', 'barrel', 0, 0), piece('b', WALL, 4, 0), piece('c', 'barrel', 9, 0), piece('d', 'no such piece', 0, 9)]))
      .toStrictEqual({ barrel: BUILDABLE_BY_ID.barrel.size, stonewall: BUILDABLE_BY_ID.stonewall.size });
  });
});

describe('what stood on a piece whose height has changed', () => {
  it('stands on it again, and so does all that stood on that', () => {
    const stood = [
      // (in no order: a save has them in the order they were built)
      piece('third', 'barrel', 0.2, 0, 1 + BRICK_TOP), piece('barrel', 'barrel', 0, 0, 0), piece('second', BRICK, 0.1, 0.1, 1),
      piece('fourth', BRICK, 0, 0, 2 + BRICK_TOP), piece('beside it', BRICK, 3, 0, 0),
    ];
    const now = restacked(stood, WERE);
    expect(heights(now)).toEqual({
      barrel: 0, second: BARREL_TOP, third: +(BARREL_TOP + BRICK_TOP).toFixed(4), fourth: +(2 * BARREL_TOP + BRICK_TOP).toFixed(4), 'beside it': 0,
    });
    expect(now.map((b) => b.id)).toEqual(stood.map((b) => b.id));
    expect(now[4]).toBe(stood[4]); // what has not moved is the same piece still
    expect(stood[2].y).toBe(1); // and the save that is read is not written in
  });

  it('goes on the tallest that is under it now, whichever it lay on then', () => {
    // a wall laid on a barrel, over a corner that was the lower of the two
    const barrel = piece('barrel', 'barrel', 0, 0, 0), corner = piece('corner', 'mc001', 3, 0, 0), wall = piece('wall', WALL, 2, 0, 1);
    for (const stood of [[barrel, corner, wall], [corner, barrel, wall]]) {
      expect(heights(restacked(stood, { ...WERE, mc001: [4, 0.9, 4] }))).toEqual({ barrel: 0, corner: 0, wall: heightOf('mc001') });
    }
  });

  it('stays on the ground if it stood there, though the two run into each other', () => {
    const stood = [piece('barrel', 'barrel', 0, 0, 0), piece('brick', BRICK, 0.2, 0, 0), piece('sunk', BRICK, 0, 0.2, 0.4)];
    expect(restacked(stood, WERE)).toEqual(stood);
  });

  it('is told by where it stood: not what stands beside, higher or lower, in another world, or hangs free', () => {
    const stood = [
      piece('barrel', 'barrel', 0, 0, 0),
      piece('beside', BRICK, 0.9, 0, 1), // (0.5 and 0.35: their edges are 5 cm apart)
      piece('touching', BRICK, -0.84, 0, 1), // (they share a centimetre, which is to touch)
      piece('free', BRICK, 0, 0, 1.3), piece('in another world', BRICK, 0, 0, 1, { world: 'template-02' }),
      piece('of no height told', BRICK, 5, 5),
    ];
    const now = restacked(stood, WERE);
    expect(now).toEqual(stood);
    for (const [i, b] of now.entries()) expect(b, b.id).toBe(stood[i]);
  });

  it('as wide and as deep as the two were then, each turned as it stands', () => {
    // a wall is 8 m by 2.8: its end reaches the barrel one way round, and not the other
    const on = (rot: 0 | 1) => heights(restacked([piece('barrel', 'barrel', 0, 0, 0), piece('wall', WALL, 4, 0, 1, { rot })], WERE)).wall;
    expect([on(0), on(1)]).toEqual([BARREL_TOP, 1]);
    // ...and it reached the barrel as that was then, though not as it is now
    const edge = (x: number) => heights(restacked([piece('barrel', 'barrel', 0, 0, 0), piece('brick', BRICK, x, 0, 1)], WERE)).brick;
    expect([edge(0.8), edge(0.86)]).toEqual([BARREL_TOP, 1]);
  });

  it('at another height, on the ground of its own world', () => {
    const plot = [piece('barrel', 'barrel', 1300, 900, 21, { world: 'template-02' }), piece('brick', BRICK, 1300, 900, 22, { world: 'template-02' })];
    expect(heights(restacked(plot, WERE))).toEqual({ barrel: 21, brick: 21 + BARREL_TOP });
  });

  it('never on what nothing can be put on', () => {
    // a cannon has grown too, and nobody builds on one: a wall over it lies on the brick beside it, which was as high
    const over = [piece('cannon', 'cannon', 0, 0, 0), piece('brick', BRICK, 0, 2, 0), piece('wall', WALL, 0, 1, BRICK_TOP)];
    expect(heightOf('cannon')).toBeGreaterThan(BRICK_TOP);
    expect(restacked(over, { cannon: [1.6, BRICK_TOP, 2.4] })).toEqual(over);
  });

  it('and nothing is touched as long as every piece is as large as it was', () => {
    const stood = [piece('barrel', 'barrel', 0, 0, 0), piece('brick', BRICK, 0, 0, BARREL_TOP)];
    expect(restacked(stood, sizesOf(stood))).toBe(stood);
    expect(restacked(stood, {})).toBe(stood); // (a save that does not say)
    // wider or narrower is no reason to move
    expect(restacked(stood, { barrel: [3, BARREL_TOP, 3] })).toBe(stood);
  });
});

describe('a save and its load', () => {
  const game = () => useGameStore.getState();
  afterEach(() => game().newGame(HERO));

  it('tell how large the pieces are, the one in hand among them, and stand them as they are now', () => {
    game().newGame(HERO);
    const held = piece('b9', 'fence', 9, 9, 0);
    useGameStore.setState({ buildings: [piece('b1', 'barrel', 0, 0, 0), piece('b2', BRICK, 0, 0, BARREL_TOP)], movingBuilding: held });
    const save = JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
    expect(save.sizes).toEqual(sizesOf([{ type: 'barrel' }, { type: BRICK }, { type: 'fence' }]));
    game().loadFromSave(save);
    expect(heights(game().buildings)).toEqual({ b1: 0, b2: BARREL_TOP, b9: 0 });
    // the same, saved when a barrel was a metre high
    game().loadFromSave({ ...save, sizes: { ...save.sizes, ...WERE }, buildings: save.buildings.map((b) => (b.id === 'b2' ? { ...b, y: 1 } : b)) });
    expect(heights(game().buildings)).toEqual({ b1: 0, b2: BARREL_TOP, b9: 0 });
    expect('sizes' in game()).toBe(false);
    expect(game().toSave().sizes!.barrel).toEqual(BUILDABLE_BY_ID.barrel.size);
  });

  it('put a stack where the build view would have: every piece that can be stacked, two high, on what grew and what shrank', () => {
    game().newGame(HERO);
    const base = ['barrel', 'oc6098-3', 'oc6098-5', 'gen_00_l3015300', 'oc6096-5'], stackable = BUILDABLES.filter((b) => b.stackable && !b.onlyAt);
    const were: Record<string, Size> = Object.fromEntries(base.map((type, i) => [type, [BUILDABLE_BY_ID[type].size[0], 1 + i, BUILDABLE_BY_ID[type].size[2]]]));
    for (const [i, type] of base.entries()) {
      for (const b of stackable) {
        const stood = [piece('a', type, 0, 0, 0), piece('b', b.id, 0, 0, 1 + i)];
        useGameStore.setState({ buildings: [stood[0]] });
        expect(restacked(stood, were)[1].y, `${b.id} on ${type}`).toBeCloseTo(game().evalPlacement(b.id, 0, 0, 0).y, 9);
      }
    }
  });
});

describe('whether two footprints meet', () => {
  it('goes by both ways, and leaves out a touch', () => {
    const at = (x: number, z: number) => ({ x, z });
    expect(footprintsMeet(at(0, 0), [2, 4], at(1.97, 0), [2, 4])).toBe(true);
    expect(footprintsMeet(at(0, 0), [2, 4], at(1.99, 0), [2, 4])).toBe(false);
    expect(footprintsMeet(at(0, 0), [2, 4], at(0, 3.97), [2, 4])).toBe(true);
    expect(footprintsMeet(at(0, 0), [2, 4], at(0, 3.99), [2, 4])).toBe(false);
    expect(footprintsMeet(at(5, 5), sizeFor(WALL, 1), at(5, 8), [1, 1])).toBe(true);
    expect(footprintsMeet(at(5, 5), sizeFor(WALL, 0), at(5, 8), [1, 1])).toBe(false);
  });
});
