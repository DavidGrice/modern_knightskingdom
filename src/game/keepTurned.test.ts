// A castle that is turned: laid so, or picked up and set down so, all that stands on it goes round with its foundation.
import { beforeEach, describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { MAX_LAND_TIER } from './data/buildables';
import { marksIn } from './foesEngines';
import { KEEP_SITE_ID, siteById, siteSocketName, siteSocketWorld } from './sites/sites';
import { solidsIn } from './solids';
import { useGameStore } from './store/gameStore';
import { wayOut } from './wayOut';

const castle = () => siteById(game(), KEEP_SITE_ID)!;
const placeOf = (socket: string) => { const { x, z } = siteSocketWorld(castle(), socket)!; return [+x.toFixed(3), +z.toFixed(3)]; };
const raise = (socket: string, part: string) => { game().raiseKeepPart(socket, part); game().workKeepPart(socket, 1); };

beforeEach(() => {
  begin({ nodes: [], buildings: [], keep: null, landTier: MAX_LAND_TIER, unlocks: ['keep', 'mining'] });
  game().addItems({ stone: 900, plank: 900, wood: 900, iron_bar: 90 }, 'grant');
});

describe('a castle foundation', () => {
  it('is laid as it was turned, and its places are called by where they have come to', () => {
    expect(game().placeBuilding('keep', 0, -10, 1)).toBe(true);
    expect(game().keep!.rot).toBeCloseTo(Math.PI / 2);
    expect(game().buildings[0].rot).toBe(1);
    // a quarter to the left: what is north comes to the west
    expect([placeOf('n'), placeOf('nw'), placeOf('e')]).toEqual([[-6.8, -10], [-6, -4], [0, -16.8]]);
    expect(['n', 'nw', 'e', 'hall'].map((id) => siteSocketName(castle(), id))).toEqual(['West Wall', 'Southwest Corner', 'North Wall', 'The Bailey']);
  });

  it('is turned as it is moved, with all that stands on it, for whoever walks there or shoots at it', () => {
    game().placeBuilding('keep', 0, -10, 0);
    raise('n', 'wall_low');
    expect(siteSocketName(castle(), 'n')).toBe('North Wall');
    const walls = () => solidsIn(null).length, stood = walls();
    game().pickupKeep();
    expect(game().finishMove(4, -10, 1)).toBe(true);
    expect([game().keep!.x, game().keep!.parts, game().buildings[0].rot]).toEqual([4, { n: 'wall_low' }, 1]);
    expect(placeOf('n')).toEqual([-2.8, -10]);
    expect(marksIn(game()).map(({ x, z }) => [+x.toFixed(3), +z.toFixed(3)])).toEqual([[-2.8, -10]]);
    expect(walls()).toBe(stood);
    // whoever comes out of its hall steps into the yard on the side its front has come to
    const out = wayOut(game().buildings[0], []);
    expect([+(out.x - 4).toFixed(3), +(out.z + 10).toFixed(3), +out.yaw.toFixed(3)]).toEqual([6, 0, 1.571]);
  });

  it('is turned still after it is saved and loaded, and put back as it was if it is not set down', () => {
    game().placeBuilding('keep', 0, -10, 3);
    raise('n', 'wall_low');
    const was = game().keep;
    game().pickupKeep();
    expect(JSON.parse(JSON.stringify(game().toSave().keep))).toEqual(JSON.parse(JSON.stringify({ ...was, hp: {} })));
    game().cancelMove();
    expect(game().keep).toEqual({ ...was, hp: {} });
    game().loadFromSave(JSON.parse(JSON.stringify(game().toSave())));
    expect(placeOf('n')).toEqual([6.8, -10]);
    // ...and turned back it is as one that never was
    game().pickupKeep();
    game().finishMove(0, -10, 0);
    expect('rot' in JSON.parse(JSON.stringify(game().toSave().keep))).toBe(false);
    expect(useGameStore.getState().keep).toMatchObject({ x: 0, y: 0, z: -10, parts: { n: 'wall_low' } });
  });
});
