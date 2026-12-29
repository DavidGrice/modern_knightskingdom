import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { agentManager } from '@/ai/core/AgentManager';
import { audio } from '@/lib/audio';
import { COMPANION_ID } from '../data/companion';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { dungeonState } from '../dungeon';
import { useRoad } from '../encounters/folk';
import { playerState } from '../playerState';
import { ledFolk, stepLed } from '../prisoners/led';
import { useGameStore } from '../store/gameStore';
import type { CharacterConfig, PlacedBuilding, ResourceNodeState } from '../types';
import { findTarget } from './findTarget';

// G-14b · Tam, the companion squire, greeted by a player who looks at him and has nothing else in reach. Until wave 76.5
// he was offered first, wherever the player looked: he follows at 2 m, inside the 3.4 m he is greeted from, so whoever he
// stood by could chop, build, open or take nothing, nor go home, for a greeting. Here he stands where he does most harm:
// between the player and what he is at.

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const TALK = ['talk_companion', 'Talk to Tam', true];
const tam = { x: 0, z: 0 };
// clear ground: no horse, no boundary stone, no brook in reach
const AT = { x: 150, z: 150 };

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({ nodes: [], buildings: [], companionRecruited: true, notify: () => {} } as never);
  vi.spyOn(agentManager, 'get').mockImplementation(((id: string) => (id === COMPANION_ID ? { position: { ...tam, y: 0 } } : undefined)) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  dungeonState.layout = null;
});

/** what the player is offered at (x, z), his eye 1.6 above `ground`, looking level toward (lx, lz) */
function offered(x: number, z: number, lx: number, lz: number, ground = 0) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(x, ground + 1.6, z);
  camera.lookAt(lx, ground + 1.2, lz);
  camera.updateMatrixWorld(true);
  const t = findTarget({ camera, pos: { current: camera.position.clone() } }, game());
  return t && [t.kind, t.label, t.actionable];
}
/** Tam a step before him, on the way to what he looks at, 2.4 m off */
const between = (x: number, z: number) => Object.assign(tam, { x: x + 0.3, z: z + 1.2 });
const put = (id: string, type: string, x: number, z: number, world: string | null = null, built = 1): PlacedBuilding =>
  ({ id, type, x, z, y: 0, rot: 0, built, world });

describe('Tam beside the player', () => {
  it('at home what the player is at comes first: a tree, a site, a workbench, a gate', () => {
    const { x, z } = AT;
    between(x, z);
    const tree: ResourceNodeState = { id: 't1', kind: 'tree', x, z: z + 2.4, scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null };
    useGameStore.setState({ nodes: [tree] });
    expect(offered(x, z, x, z + 2.4)).toEqual(['tree', 'Chop the tree', true]);
    for (const [type, built, want] of [
      ['stonewall', 0.5, ['construct', 'Build the Castle Wall (Crenellated) (50%)', true]],
      ['workbench', 1, ['station', 'Use the Workbench', true]],
      ['gate', 1, ['gate', 'Close the gate', true]],
    ] as const) {
      useGameStore.setState({ nodes: [], buildings: [put('b1', type, x, z + 2.4, null, built)] });
      expect(offered(x, z, x, z + 2.4), type).toEqual(want);
    }
  });

  it('with nothing else in reach he is greeted by a player who looks at him, and by no other', () => {
    const { x, z } = AT;
    between(x, z);
    expect(offered(x, z, x, z + 2.4)).toEqual(TALK);
    expect(offered(x, z, x, z - 2.4)).toBeNull(); // his back to him
    Object.assign(tam, { x, z: z + 3.5 });
    expect(offered(x, z, x, z + 2.4)).toBeNull(); // out of reach
    Object.assign(tam, { x, z: z + 1.2 });
    useGameStore.setState({ companionRecruited: false });
    expect(offered(x, z, x, z + 2.4)).toBeNull();
  });

  it('and a prisoner behind him: whichever of the two he looks at', () => {
    const { x, z } = AT;
    Object.assign(playerState, { x, z, y: 0, yaw: Math.PI });
    useGameStore.setState({ prisoners: [{ id: 1, kind: 'bandit', name: 'Wymond', band: null, day: 0, jail: null }] });
    stepLed();
    Object.assign(ledFolk()!, { x, z: z + 2 });
    Object.assign(tam, { x: x + 1.2, z: z + 1.8 });
    expect(offered(x, z, x, z + 2)?.[1]).toBe('Let him go');
    expect(offered(x, z, tam.x, tam.z)).toEqual(TALK);
    useRoad.setState({ folk: [] });
  });

  it('at a destination: the player\'s own site, the way home to one turned from him, the greeting to one who looks at him', () => {
    const { origin: o } = WORLD_DESTINATION_BY_ID['challenge-3'];
    const [x, z] = [o.x, o.z - 60];
    useGameStore.setState({ destination: 'challenge-3' });
    between(x, z);
    expect(offered(x, z, x, z + 2.4, 20)).toEqual(TALK);
    expect(offered(x, z, x, z - 2.4, 20)).toEqual(['travel_return', 'Return home', true]);
    useGameStore.setState({ buildings: [{ ...put('c1', 'stonewall', x, z + 2.4, 'challenge-3', 0.5), y: 20 }] });
    expect(offered(x, z, x, z + 2.4, 20)).toEqual(['construct', 'Build the Castle Wall (Crenellated) (50%)', true]);
  });

  it('in the Sealed Crypt its reliquary is taken over his head', () => {
    const { origin: o } = WORLD_DESTINATION_BY_ID.dungeon;
    useGameStore.setState({ destination: 'dungeon' });
    between(o.x, o.z);
    const room = { index: 2, cx: o.x, cz: o.z + 2.4, objective: 'retrieve', relicTaken: false };
    dungeonState.layout = { rooms: [room], walls: [] } as never;
    expect(offered(o.x, o.z, o.x, o.z + 2.4)).toEqual(['dungeon_relic', 'Open the Sealed Reliquary', true]);
  });
});
