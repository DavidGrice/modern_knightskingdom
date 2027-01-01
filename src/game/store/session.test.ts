// What one game leaves behind for the next one that is begun or loaded without the page being loaded anew: nothing. And a loaded game goes
// on where one stood.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bark, barked } from '../barks';
import { combatState } from '../combat/state';
import '../combat/session';
import { useBoltStore } from '../combat/projectiles';
import { offerOf } from '../offers';
import { playerState } from '../playerState';
import { piece } from '@/testing/foe';
import { begin, game, HERO } from '@/testing/session';
import type { SaveGame } from '../types';

const saved = (): SaveGame => JSON.parse(JSON.stringify(game().toSave())) as SaveGame;
beforeEach(() => { vi.useFakeTimers(); begin({ nodes: [] }); });
afterEach(() => { vi.useRealTimers(); });

describe('the game that is loaded after another', () => {
  it('has not heard what was said in that, nor does its shot fly on, nor a blow of its', () => {
    const save = saved();
    bark('cedricCamp', { now: 1 });
    barked.add('c1s03t1a');
    useBoltStore.setState({ bolts: [{ id: 1 } as never] });
    Object.assign(combatState, { blocking: true, drawStart: 5, teleportTo: [1, 2], comboCount: 3, weapon: 'ranged' });
    game().loadFromSave(save);
    expect([barked.size, useBoltStore.getState().bolts]).toEqual([0, []]);
    expect(combatState).toMatchObject({ blocking: false, drawStart: 0, teleportTo: null, comboCount: 0, weapon: 'ranged' });
    combatState.weapon = 'melee';
  });

  it('hears nothing of a ceremony that was under way', () => {
    const save = saved();
    game().beginCeremony('Knight');
    expect(game().ceremony).toEqual({ rank: 'Knight' });
    vi.advanceTimersByTime(1000);
    game().loadFromSave(save);
    expect(game().ceremony).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(game().notifications).toEqual([]);
    game().beginCeremony('Knight'); // (and its own is held to its end)
    vi.advanceTimersByTime(5300);
    expect([game().ceremony, game().notifications.length]).toEqual([null, 1]);
  });

  it("is offered no land of the King's while it is held", () => {
    game().beginCeremony('Knight');
    expect(offerOf(game())).toBeNull();
  });
});

describe('where a loaded game goes on', () => {
  const stand = (x: number, z: number, more = {}) => Object.assign(playerState, { x, z, yaw: 1, pendingTeleport: null, ...more });
  const again = () => { const save = saved(); game().newGame(HERO); game().loadFromSave(save); return playerState.pendingTeleport && [playerState.x, playerState.z, playerState.pendingTeleport.yaw]; };

  it('is where the player stood at home', () => {
    stand(30, -20);
    expect(again()).toEqual([30, -20, 1]);
    game().newGame(HERO);
    expect([playerState.pendingTeleport, playerState.x, playerState.z]).toEqual([null, 0, 26]);
  });

  it('is where every game begins if they were elsewhere, in a building, out in the open country, or up on a wall', () => {
    stand(30, -20);
    begin({ nodes: [], buildings: [piece('b1', 'wall', 30, -20)] });
    stand(30, -20);
    expect(again()).toBeNull();
    begin({ nodes: [], destination: 'template-08' });
    stand(30, -20);
    expect(saved().stoodAt).toBeUndefined();
    begin({ nodes: [], interior: { buildingId: 'b1', type: 'keep' } as never });
    stand(30, -20);
    expect(saved().stoodAt).toBeUndefined();
    begin({ nodes: [] });
    stand(700, 0);
    expect(again()).toBeNull();
    expect([playerState.x, playerState.z]).toEqual([0, 26]);
  });
});
