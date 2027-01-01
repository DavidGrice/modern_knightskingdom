import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { agentManager } from '../core/AgentManager';
import { enemyBeliefId, ensureBelief } from '../perception/Belief';
import { combatState } from '@/game/combat/state';
import { arrived } from '@/game/realm/crossing';
import { COMPANION_ID } from '@/game/data/companion';
import { playerState, resetPlayerState } from '@/game/playerState';
import { resetCompanionAgentSync, syncCompanionAgent } from './companionSync';

// Wave 25 · Tam put down beside the player as the player changes place. G-14b · the change may come in the middle of a
// frame, after the player's own part of it: his relocation then still waits (playerState.pendingTeleport), and
// playerState is where he was.

const at = () => { const { position: p, region } = agentManager.get(COMPANION_ID)!; return [p.x, p.z, region]; };

beforeEach(() => {
  agentManager.clear();
  resetCompanionAgentSync();
  resetPlayerState();
  Object.assign(playerState, { x: 10, z: 20 });
  syncCompanionAgent(true, null);
});
afterEach(() => {
  agentManager.clear();
  resetCompanionAgentSync();
  resetPlayerState();
  combatState.teleportTo = null;
});

describe('Tam, the player changing place', () => {
  it('moved already (a travel between frames): beside him', () => {
    expect(at()).toEqual([11.2, 21.2, null]);
    Object.assign(playerState, { x: -2250, z: -4287 });
    syncCompanionAgent(true, 'challenge-4');
    expect(at()).toEqual([-2249, -4285.6, 'challenge-4']);
  });

  it('comes along on a journey: behind whoever arrives, whichever way they look', () => {
    for (const yaw of [0, Math.PI / 2, Math.PI, -2]) {
      arrived({ x: 300, z: -40, yaw, place: 'template-02' });
      const { position: { x, z }, region } = agentManager.get(COMPANION_ID)!, [dx, dz] = [x - 300, z + 40];
      expect(region).toBe('template-02');
      expect(-Math.sin(yaw) * dx - Math.cos(yaw) * dz).toBeLessThan(-1); // (so far ahead)
      expect(Math.hypot(dx, dz)).toBeLessThan(2);
    }
  });

  it('and so he is wherever one comes by a gate, a raven or a fall: to the right, for at a knighting the camera stands on the left', () => {
    for (const yaw of [0, Math.PI / 2, Math.PI, -2]) {
      syncCompanionAgent(true, null);
      playerState.pendingTeleport = { x: 300, z: -40, yaw };
      syncCompanionAgent(true, 'challenge-1');
      const { x, z } = agentManager.get(COMPANION_ID)!.position, [dx, dz] = [x - 300, z + 40];
      expect(-Math.sin(yaw) * dx - Math.cos(yaw) * dz).toBeCloseTo(-1.4);
      expect(Math.cos(yaw) * dx - Math.sin(yaw) * dz).toBeCloseTo(1);
    }
  });

  // where he believed them to be is a spot in the next world as well, and he ran at them there
  it('leaves whoever he saw there where they were, and remembers them while the player stays', () => {
    const { bb } = agentManager.get(COMPANION_ID)!;
    ensureBelief(bb, enemyBeliefId(7), 1);
    syncCompanionAgent(true, null);
    expect(bb.beliefs.size).toBe(1);
    syncCompanionAgent(true, 'challenge-4');
    expect(bb.beliefs.size).toBe(0);
  });

  it('not moved yet (E on "Return home", a knighting): beside where he is about to be, not where he was', () => {
    Object.assign(playerState, { x: -2250, z: -4287 });
    syncCompanionAgent(true, 'challenge-4');
    playerState.pendingTeleport = { x: 4, z: 7, yaw: 0 };
    syncCompanionAgent(true, null);
    expect(at()).toEqual([5, 8.4, null]);
    // and left to himself after: the relocation applied, no second put-down
    agentManager.get(COMPANION_ID)!.position.set(6, 0, 9);
    Object.assign(playerState, { x: 4, z: 7, pendingTeleport: null });
    syncCompanionAgent(true, null);
    expect(at()).toEqual([6, 9, null]);
  });

  it('knocked out away from home: beside the meadow he is carried back to, not where he fell', () => {
    Object.assign(playerState, { x: -2250, z: -4287 });
    syncCompanionAgent(true, 'challenge-4');
    combatState.teleportTo = [0, 26]; // playerDamage.ts's own way to move him
    syncCompanionAgent(true, null);
    expect(at()).toEqual([1, 27.4, null]);
  });
});
