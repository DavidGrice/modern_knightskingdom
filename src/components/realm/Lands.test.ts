// The lands of the realm: one after the other, the player's before all others, and one that cannot be had is no reason for the rest.
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isLaid } from '@/game/ground';
import { playerState } from '@/game/playerState';
import { LOTS } from '@/game/realm/plan';
import { trailOf } from '@/game/realm/trails';
import { mountScene, type Mounted } from '@/testing/scene';
import { begin } from '@/testing/session';
import Lands, { nextLand } from './Lands';

/** each of the original's worlds is a level square here, but for one whose file is missing */
vi.mock('@/game/models', async () => {
  const { models } = await import('@/testing/models');
  return { ...models, useModel: (url: string) => { if (url.includes('template-03')) throw new Error('no such file'); return models.useModel(url); } };
});
vi.mock('@/game/templateBake', async () => {
  const three = await import('three');
  return { visitedBake: () => {
    const land = new three.Group().add(new three.Mesh(new three.PlaneGeometry(800, 800).rotateX(-Math.PI / 2)));
    return { land, rest: new three.Group(), trees: [] };
  } };
});
vi.mock('../places/JewelDeeps', () => ({ default: () => null, DeepsFromAfar: () => null, DayOnTheLake: () => null }));
vi.mock('../places/WildPlace', () => ({ default: () => null }));
vi.mock('../places/QueensGardens', () => ({ default: () => null, GardensFromAfar: () => null }));

let mounted: Mounted;
beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); Object.assign(playerState, { x: 0, z: 0 }); });
afterEach(async () => {
  vi.useRealTimers();
  await mounted.unmount();
  vi.restoreAllMocks();
  begin();
});
const laid = () => Object.keys(LOTS).filter(isLaid);
const pass = (ms: number) => mounted.change(() => { vi.advanceTimersByTime(ms); });
const fields = () => { let n = 0; mounted.scene.traverse((o) => { if (o.name === 'a field') n++; }); return n; };

describe('the lands of the realm', () => {
  it('come one after the other once the game has begun, the nearest first, with a field for each till then', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    begin();
    mounted = await mountScene(createElement(Lands));
    expect([laid(), fields()]).toEqual([[], Object.keys(LOTS).length]);
    await pass(1300);
    expect(laid()).toEqual([nextLand([], 0, 0)]);
    for (const _ of Object.keys(LOTS)) await pass(400);
    expect(laid()).toEqual(Object.keys(LOTS).filter((place) => place !== 'template-03'));
    expect(fields()).toBe(1); // (that one's)
    expect(trailOf('template-02')!.length).toBeGreaterThan(5);
    expect(trailOf('queens-gardens')).toBeUndefined();
  });

  it('is the one the player is in at once, wherever they come to stand; and none is seen from behind a door', async () => {
    begin({ destination: 'template-08' });
    mounted = await mountScene(createElement(Lands));
    expect(laid()).toEqual(['template-08']);
    await mounted.change(() => begin({ destination: 'template-04' }));
    expect(laid()).toEqual(['template-04', 'template-08']);
    expect(mounted.scene.getObjectByName('the lands')!.visible).toBe(true);
    await mounted.change(() => begin({ destination: 'arena' }));
    expect(mounted.scene.getObjectByName('the lands')!.visible).toBe(false);
    expect(laid()).toHaveLength(2);
  });
});

it('the next one is the nearest that is missing', () => {
  const { x, z } = LOTS['template-04'];
  expect(nextLand([], x, z)).toBe('template-04');
  expect(nextLand(['template-04'], x, z)).not.toBe('template-04');
  expect(nextLand(Object.keys(LOTS), x, z)).toBeUndefined();
});
