// What foes turn their engines on: which spot of which piece, and when.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { gameClock } from './clock';
import { heightOf } from './data/buildables';
import { KEEP_PART_BY_ID, KEEP_SOCKETS } from './data/keep';
import { newEngine } from './engines';
import { marksIn, takeAim, throwAtMark, TAKES_AIM, type FoesEngine } from './foesEngines';
import { stepShots, useSiegeStore } from './siege';
import type { GameState } from './store/gameStore';
import { runSessionResetHooks } from './store/sessionHooks';
import type { PlacedBuilding } from './types';

const DT = 1 / 60;
const piece = (id: string, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type: 'stonewall', x: 0, z: 0, rot: 0, built: 1, ...over });
const homestead = (...buildings: PlacedBuilding[]): Pick<GameState, 'buildings' | 'keep'> => ({ buildings, keep: null });
afterEach(() => { runSessionResetHooks(); vi.restoreAllMocks(); });

describe('what foes turn their engines on', () => {
  it('is every finished piece at home, half way up it, wherever it stands and however large it is', () => {
    const half = heightOf('stonewall') / 2;
    const st = homestead(
      piece('wall', { x: 4, z: -7 }), piece('upper', { y: 3, scale: 2 }), piece('begun', { built: 0.9 }), piece('elsewhere', { world: 'template-08' }),
    );
    expect(marksIn(st)).toEqual([{ id: 'wall', keep: false, x: 4, y: half, z: -7 }, { id: 'upper', keep: false, x: 0, y: 3 + 2 * half, z: 0 }]);
  });

  it('is the keep piece by piece, and not what stands for all of it among the buildings', () => {
    const [north, begun] = KEEP_SOCKETS, part = 'corner_block';
    const keep = { x: 50, z: 60, y: 2, parts: { [north.id]: part, [begun.id]: part }, built: { [north.id]: 1, [begun.id]: 0.5 } };
    expect(marksIn({ ...homestead(piece('k', { type: 'keep' })), keep } as never)).toEqual([
      { id: north.id, keep: true, x: 50 + north.x, y: 2 + heightOf(KEEP_PART_BY_ID[part].piece) / 2, z: 60 + north.z },
    ]);
  });

  it('is chosen when it is time to turn the engine there, and not before', () => {
    const e: FoesEngine = newEngine('oc6096-4', { x: 0, y: 0, z: 30 }, 0), st = homestead(piece('wall'));
    expect([takeAim(e, st, TAKES_AIM + 1, DT), e.mark]).toEqual([false, undefined]);
    takeAim(e, st, TAKES_AIM - 1, DT);
    expect(e.mark?.id).toBe('wall');
  });

  it('takes the harm, and nothing else, where the shot was aimed: up on its wall, and not on the ground behind', () => {
    const heard: [string, number, number][] = [];
    vi.spyOn(audio, 'playAt').mockImplementation(((name: string, x: number, z: number) => { heard.push([name, x, z]); }) as never);
    const e: FoesEngine = newEngine('oc6096-4', { x: 0, y: 0, z: 0 }, 0);
    e.mark = { id: 'wall', keep: false, x: 0, y: 6, z: -20 };
    throwAtMark(e, 16, 'was battered');
    expect(e.mark).toBeUndefined();
    const [shot] = useSiegeStore.getState().shots;
    while (useSiegeStore.getState().shots.length) { gameClock.advance(DT); stepShots(); }
    expect([shot.pos.x, shot.pos.y, shot.pos.z]).toEqual([expect.closeTo(0, 0), expect.closeTo(6, 0), expect.closeTo(-20, 0)]);
    expect(heard.map(([name]) => name)).toEqual(['trebuchet', 'explosion']);
  });
});
