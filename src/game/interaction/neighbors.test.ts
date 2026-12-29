// One can talk to one's own people wherever they are up and about: looked at, in reach, and with nothing else to do there.
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { agentManager } from '@/ai/core/AgentManager';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { COMPANION_ID } from '../data/companion';
import { pocketFor } from '../data/interiors';
import { INTERIOR_RESIDENTS, NPC_BY_ID } from '../data/npcs';
import { defenderState, registerDefender, resetDefenders } from '../defenders';
import { inTalk } from '../encounters/folk';
import { worldEnv } from '../env';
import { standingIn } from '../indoors';
import { ridingState } from '../riding';
import { useGameStore } from '../store/gameStore';
import type { PlacedBuilding, Villager } from '../types';
import { registerVillagerCombat, resetVillagerCombat } from '../villagerCombat';
import { resetVillagerMobs, villagerMobs } from '../villagerMobs';
import { findTarget } from './findTarget';
import { performAction, type ActionCtx } from './performAction';

const AT = { x: 150, z: 150 };
const WAT: Villager = { id: 'v1', name: 'Wat', job: 'miner' }, EDDA: Villager = { id: 'v2', name: 'Edda', job: 'farmer' };
const ADA: Villager = { id: 'g1', name: 'Ada', job: 'defender', loadout: 'bow' };
const piece = (id: string, type: string, x: number, z: number, built = 1): PlacedBuilding => ({ id, type, x, z, rot: 0, built });

/** what is offered to a player who stands at (x, z) with his feet at `y`, and looks along (dx, dz) */
function offered(dx: number, dz: number, { x, z, y = 0 }: { x: number; z: number; y?: number } = AT) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(x, y + 1.6, z);
  camera.lookAt(x + dx, y + 1.4, z + dz);
  camera.updateMatrixWorld(true);
  const t = findTarget({ camera, pos: { current: camera.position.clone() } }, game());
  return t && [t.kind, t.label];
}
const put = (v: Villager, dx: number, dz: number, more = {}) => { villagerMobs[v.id] = { x: AT.x + dx, z: AT.z + dz, ...more }; };
const TALK = ['villager', 'Talk to Wat'];

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ nodes: [], buildings: [], villagers: [WAT, EDDA] });
  Object.assign(worldEnv, { time: 0.5, night: 0, rain: 0 });
  return () => { vi.restoreAllMocks(); resetVillagerMobs(); resetVillagerCombat(); resetDefenders(new Set()); ridingState.active = false; };
});

describe('one of the homestead', () => {
  it('is talked to when looked at in reach, by one press: of two, the one looked at', () => {
    put(WAT, 0, -2.5);
    put(EDDA, -2.5, 0);
    expect([offered(0, -1), offered(-1, 0), offered(0, 1)]).toEqual([TALK, ['villager', 'Talk to Edda'], null]);
    performAction({} as ActionCtx, { id: 'v1', kind: 'villager', label: '', duration: 0, actionable: true }, game());
    expect([inTalk.with, game().panel]).toEqual(['v1', 'meeting']);
  });

  it('is left alone out of reach, in a house or in bed, knocked down, in another world, and from the saddle', () => {
    put(WAT, 0, -5);
    expect(offered(0, -1)).toBeNull();
    put(WAT, 0, -2, { indoors: 'h1' });
    expect(offered(0, -1)).toBeNull();
    put(WAT, 0, -2, { abed: 'b1' });
    expect(offered(0, -1)).toBeNull();
    put(WAT, 0, -2);
    registerVillagerCombat('v1').state = 'downed';
    expect(offered(0, -1)).toBeNull();
    registerVillagerCombat('v1').state = 'ok';
    expect(offered(0, -1)).toEqual(TALK);
    expect(offered(0, -1, { ...AT, y: 5 })).toBeNull(); // (from the top of a wall)
    ridingState.active = true;
    expect(offered(0, -1)![0]).toBe('dismount');
  });

  it('comes after all that there is to do, and before Tam', () => {
    put(WAT, 0.2, -1.2);
    vi.spyOn(agentManager, 'get').mockImplementation(((id: string) => (id === COMPANION_ID ? { position: { x: AT.x, y: 0, z: AT.z - 1.4 } } : undefined)) as never);
    useGameStore.setState({ companionRecruited: true });
    expect(offered(0, -1)).toEqual(TALK);
    useGameStore.setState({ nodes: [{ id: 't1', kind: 'tree', x: AT.x, z: AT.z - 2.4, scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null }] });
    expect(offered(0, -1)).toEqual(['tree', 'Chop the tree']);
    useGameStore.setState({ nodes: [], buildings: [piece('w1', 'workbench', AT.x, AT.z - 2.4)] });
    expect(offered(0, -1)).toEqual(['station', 'Use the Workbench']);
  });

  it('who was one of the court before is there once: not as both', () => {
    const { x, z, name } = NPC_BY_ID.farmer_alric, alric: Villager = { id: 'farmer_alric', name, job: 'idle' };
    useGameStore.setState({ villagers: [] });
    expect(offered(0, -1, { x, z: z + 2 })).toEqual(['npc', `Talk to ${name}`]);
    useGameStore.setState({ villagers: [alric] });
    villagerMobs.farmer_alric = { x: 0, z: 0 };
    expect(offered(0, -1, { x, z: z + 2 })?.[1]).not.toBe(`Talk to ${name}`);
    villagerMobs.farmer_alric = { x, z };
    expect(offered(0, -1, { x, z: z + 2 })?.[0]).toBe('villager');
  });
});

describe('a guard', () => {
  it('is talked to by whoever is as high as he is, and not on a ladder', () => {
    useGameStore.setState({ villagers: [ADA] });
    Object.assign(registerDefender('g1', AT.x, 0, AT.z - 2), { x: AT.x, y: 0, z: AT.z - 2 });
    expect(offered(0, -1)).toEqual(['villager', 'Talk to Ada']);
    const way = { long: 4 } as never;
    Object.assign(defenderState.g1, { y: 5, climb: { way, gone: 4 } });
    expect([offered(0, -1), offered(0, -1, { ...AT, y: 5 })]).toEqual([null, ['villager', 'Talk to Ada']]);
    Object.assign(defenderState.g1, { y: 5, climb: { way, gone: 2 } });
    expect(offered(0, -1, { ...AT, y: 5 })).toBeNull();
  });
});

describe('in a house', () => {
  it('whoever came in out of the rain is talked to there, and the way out is left to whoever looks at the door', () => {
    const house = piece('s1', 'storehouse', 10, 10);
    useGameStore.setState({ buildings: [house], interior: 's1' });
    put(WAT, 0, 0, { indoors: 's1' });
    const { x, z } = standingIn(house, 'v1')!;
    expect(offered(0, 1, { x, z: z - 2 })).toEqual(TALK);
    expect(offered(0, -1, { x, z: z - 2 })![0]).toBe('interior_exit');
    put(WAT, 0, 0, { indoors: 's1', abed: 's1' });
    expect(offered(0, 1, { x, z: z - 2 })![0]).toBe('interior_exit');
  });

  it('beside Corwin in his storehouse it is whoever of the two one looks at, and Corwin if it is neither', () => {
    const house = piece('s1', 'storehouse', 10, 10), room = pocketFor('storehouse', 's1'), { localX, localZ } = INTERIOR_RESIDENTS.storehouse;
    useGameStore.setState({ buildings: [house], interior: 's1' });
    put(WAT, 0, 0, { indoors: 's1' });
    const wat = standingIn(house, 'v1')!, corwin = { x: room.x + localX, z: room.z + localZ }, me = { x: corwin.x, z: corwin.z - 1.2 };
    expect(Math.hypot(wat.x - me.x, wat.z - me.z)).toBeLessThan(3.4);
    const lookingAt = (it: { x: number; z: number }) => offered(it.x - me.x, it.z - me.z, me);
    expect([lookingAt(wat), lookingAt(corwin), offered(0, -1, me)]).toEqual([TALK, ['npc', 'Talk to Corwin'], ['npc', 'Talk to Corwin']]);
  });
});

describe('in a settlement', () => {
  it('its people are talked to, and nobody is sent home by a slip while they are near', () => {
    const tilda = { ...WAT, id: 's1', name: 'Tilda', world: 'template-04' };
    useGameStore.setState({ destination: 'template-04', villagers: [tilda, EDDA] });
    put(tilda, 0, -2.5);
    put(EDDA, 2, 0);
    expect([offered(0, -1), offered(1, 0)]).toEqual([['villager', 'Talk to Tilda'], ['travel_return', 'Return home']]);
    const home = () => {
      const camera = new THREE.PerspectiveCamera();
      camera.position.set(AT.x, 1.6, AT.z);
      camera.lookAt(AT.x, 1.4, AT.z + 1);
      camera.updateMatrixWorld(true);
      return findTarget({ camera, pos: { current: camera.position.clone() } }, game())!.duration > 0;
    };
    expect(home()).toBe(true);
    put(tilda, 0, -20);
    expect(home()).toBe(false);
  });
});
