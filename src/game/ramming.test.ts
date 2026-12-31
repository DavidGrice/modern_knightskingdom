import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from './store/gameStore';
import { ramMeets, type RamsPlace } from './ramming';
import { siteSocketWorld } from './sites/sites';
import type { PlacedBuilding } from './types';

const game = () => useGameStore.getState();
const piece = (id: string, type: string, x: number, z: number, more: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type, x, z, rot: 0, built: 1, ...more });
/** a ram four metres long that points north from there, its tip so far short of z = 0 */
const short = (gap: number, x = 0): RamsPlace => ({ x, z: gap + 4, yaw: 0, long: 4 });
/** what it is up against: a piece, or a castle's by its socket */
const met = (ram: RamsPlace, world: string | null = null, id?: string) => {
  const solid = ramMeets(game(), world, ram, id);
  return solid && (solid.socket ?? solid.of);
};
const stand = (...buildings: PlacedBuilding[]) => useGameStore.setState({ buildings, gateOpen: {}, keep: null, sites: [] });

beforeEach(() => stand());

describe('what a ram is up against', () => {
  it('is a wall that its tip touches, wherever along that, and no wall beside it or farther on', () => {
    stand(piece('w', 'palisade', 0, -0.25)); // its face is at z = 0
    for (const x of [-2.5, -1.9, 0, 1.9, 2.5]) expect(met(short(0.2, x)), `${x}`).toBe('w');
    expect([met(short(0.4)), met(short(0.2, 3.1)), met(short(0.2, -3.1))]).toEqual([null, null, null]);
  });

  it('is a wall it has been pushed into, as long as any of it is in that', () => {
    stand(piece('w', 'palisade', 0, -0.25));
    for (const gap of [0, -1, -2, -3, -4]) expect(met(short(gap)), `${gap}`).toBe('w');
    expect(met(short(-5))).toBeNull();
    expect(met({ ...short(0.2), z: -4.7, yaw: 0 })).toBeNull(); // (behind it)
    expect(met({ ...short(0.2), z: -4.7, yaw: Math.PI })).toBe('w'); // (and with its head the other way)
  });

  it('is the first of them, whichever was built first', () => {
    const near = piece('near', 'palisade', 0, -0.25), far = piece('far', 'palisade', 0, -0.8);
    stand(near, far);
    expect(met(short(0))).toBe('near');
    stand(far, near);
    expect(met(short(0))).toBe('near');
  });

  it('is a gate that is shut, but not one that stands open; nor a ruin, a building site, the ram itself, or what is low enough to roll over', () => {
    stand(piece('g', 'gate', 0, -0.4), piece('ram', 'warcart', 0, 2, { rot: 1 }));
    useGameStore.setState({ gateOpen: { g: false } });
    expect(met(short(0), null, 'ram')).toBe('g');
    useGameStore.setState({ gateOpen: { g: true } });
    expect(met(short(0), null, 'ram')).toBeNull();
    stand(piece('ruin', 'palisade', 0, -0.25, { built: 0, ruin: true }), piece('site', 'palisade', 0, -0.25, { built: 0.5 }));
    expect(met(short(0))).toBeNull();
  });

  it('is a castle\'s wall in the world that it is in, and passes under its open gate', () => {
    stand();
    useGameStore.setState({ keep: { x: 0, z: 0, y: 0, parts: { n: 'gatehouse', e: 'wall_crenel' }, built: { n: 1, e: 1 }, gateOpen: { n: false } } });
    const north = siteSocketWorld({ x: 0, z: 0, layout: 'grandKeep' }, 'n')!;
    const at: RamsPlace = { x: north.x, z: north.z - 4.4, yaw: Math.PI, long: 4 };
    expect([met(at), met(at, 'template-02')]).toEqual(['n', null]);
    useGameStore.setState({ keep: { ...game().keep!, gateOpen: { n: true } } });
    expect(met(at)).toBeNull();
  });
});
