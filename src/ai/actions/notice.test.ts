import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playerState } from '@/game/playerState';
import type { Agent, Intent } from '../core/Agent';
import { NOTICE_PLAYER } from './notice';

/** what he is told to do, and when he is told it (the seconds given) */
let told: [number, Intent | null][];
let now: number;
const agent = { position: { x: 10, z: 10 }, set intent(i: Intent | null) { told.push([+now.toFixed(2), i]); } } as unknown as Agent;
const ctx = () => ({ target: null, now });

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  Object.assign(playerState, { x: 12, z: 9 });
  told = [];
  now = 100;
});
afterEach(() => { vi.restoreAllMocks(); });

describe('taking notice of the player', () => {
  it('turns to him first, for long enough to be seen to, and then reacts', () => {
    const act = NOTICE_PLAYER.createActivity!();
    act.start(agent, ctx());
    const statuses = [act.update(agent, 0.1, now)]; // the think that starts an activity runs it too
    expect(told).toEqual([[100, { type: 'FACE', target: { x: 12, z: 9 } }]]);

    for (let tenths = 1; statuses.at(-1) === 'RUNNING' && tenths < 100; tenths++) {
      now = 100 + tenths / 10;
      statuses.push(act.update(agent, 0.1, now));
    }
    expect(told.slice(1)).toEqual([[100.4, { type: 'PLAY_ANIM', clip: 'anim_c_attention', loop: false, anchored: true }]]);
    expect(statuses.at(-1)).toBe('SUCCESS');
    expect(Math.abs(now - 102.2)).toBeLessThan(0.15);
  });

  it('gives it up at once when something else comes first', () => {
    const act = NOTICE_PLAYER.createActivity!();
    act.start(agent, ctx());
    act.abort(agent);
    expect(told.at(-1)![1]).toBeNull();
  });
});
