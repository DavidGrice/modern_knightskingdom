import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { SADDLE_Y } from '@/lib/horses';
import { block, plate } from '@/testing/ground';
import { useEnemyStore } from '@/game/combat';
import { pocketFor } from '@/game/data/interiors';
import { NPC_BY_ID } from '@/game/data/npcs';
import { defenderState, registerDefender } from '@/game/defenders';
import { worldEnv } from '@/game/env';
import { homeGroundY, layHomeGround, mountGround, unmountGround } from '@/game/ground';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import { aimState } from '@/game/targeting';
import type { CharacterConfig, PlacedBuilding, Villager } from '@/game/types';
import { registerVillagerMob, resetVillagerMobs, villagerMobs } from '@/game/villagerMobs';
import { dropAim, peopleHere, pinNameplate, readAim } from './aimReadout';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const CASTLE = 'template-01', RUINS = 'template-08';
const game = () => useGameStore.getState();
/** everybody one can look at, by key, and what their feet stand on */
const here = () => peopleHere(game()).map((p) => [p.key, p.feet]);
const keys = () => peopleHere(game()).map((p) => p.key);
const somebody = (id: string, over: Partial<Villager> = {}): Villager => ({ id, name: id, job: 'idle', ...over });

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({ notify: () => {} });
  worldEnv.time = 0.5;
  resetVillagerMobs();
  for (const id of Object.keys(defenderState)) delete defenderState[id];
});
afterEach(() => {
  layHomeGround(null);
  unmountGround();
  aimState.target = null;
  vi.restoreAllMocks();
});

describe('who there is to look at', () => {
  it('at home: the farmers at the road, and your own people where they are, not those of a settlement', () => {
    registerVillagerMob('wat', 12, -8);
    registerVillagerMob('fen', 3085, 1024);
    useGameStore.setState({ villagers: [somebody('wat'), somebody('fen', { world: RUINS }), somebody('unseen')] });
    const alric = NPC_BY_ID.farmer_alric;
    expect(here()).toEqual([
      ['npc:farmer_alric', homeGroundY(alric.x, alric.z)], ['npc:miller_beda', expect.any(Number)], ['villager:wat', homeGroundY(12, -8)],
    ]);
  });

  it('whoever has joined your people is one of them, and stands at the old post no more', () => {
    useGameStore.setState({ villagers: [somebody('farmer_alric')] });
    registerVillagerMob('farmer_alric', 5, 5);
    expect(keys()).toEqual(['npc:miller_beda', 'villager:farmer_alric']);
  });

  it('a guard, where he keeps watch: on the walk of his tower, and on the ground when he has come down', () => {
    registerVillagerMob('osric', -30, 30); // where he was when he was sworn
    registerDefender('osric', 7, 6.4, 9);
    useGameStore.setState({ villagers: [somebody('osric', { job: 'defender', world: RUINS })] }); // (a settler sworn stands guard at home)
    defenderState.osric.elevated = true;
    const guard = () => peopleHere(game()).find((p) => p.key === 'villager:osric')!;
    expect([guard().x, guard().z, guard().feet]).toEqual([7, 9, 6.4]);
    defenderState.osric.elevated = false;
    expect(guard().feet).toBe(homeGroundY(7, 9));
  });

  it('in another world: the court there on the ground of its castle, in its hours, and the settlers of a claim', () => {
    const king = NPC_BY_ID.king;
    mountGround(CASTLE, plate(king.x, 15.5, king.z, 200));
    registerVillagerMob('fen', king.x + 20, king.z);
    useGameStore.setState({
      destination: CASTLE, completedQuests: ['knights_arms', 'squires_errand', 'cozy_beginnings'],
      villagers: [somebody('fen', { world: CASTLE }), somebody('wat')],
    });
    registerVillagerMob('wat', 12, -8);
    expect(here()).toEqual([['npc:king', 15.5], ['npc:queen', 15.5], ['npc:john', 15.5], ['villager:fen', 15.5]]);
    worldEnv.time = 0.98; // the King and the Queen have retired
    expect(keys()).toEqual(['npc:john', 'villager:fen']);
  });

  it('the foes of this world, a rider by the boxes on his horse; not one who falls', () => {
    const spawn = (kind: 'bandit' | 'mountedRaider', x: number, world: string | null) => {
      useEnemyStore.getState().spawn(kind, x, 1072, false, undefined, false, false, 1, false, world);
      return useEnemyStore.getState().enemies.at(-1)!;
    };
    const [rider, falling] = [spawn('mountedRaider', 2444, 'template-05'), spawn('bandit', 2446, 'template-05')];
    spawn('bandit', 2445, 'template-06');
    falling.mob.state = 'dying';
    rider.mob.standY = 7;
    rider.hp = 5;
    useGameStore.setState({ destination: 'template-05', bestiary: ['mountedRaider'] });
    expect(peopleHere(game()).filter((p) => p.standing === 'hostile')).toEqual([{
      key: `enemy:${rider.id}`, kind: 'mountedRaider', name: expect.any(String), standing: 'hostile', hp: 5, maxHp: rider.maxHp, known: true,
      x: 2444, z: 1072, feet: 7, height: 7 + SADDLE_Y + 1.8, boxes: String(rider.id),
    }]);
  });
});

describe('the readout', () => {
  const camera = new THREE.PerspectiveCamera(75, 16 / 9);
  const gl = { domElement: { clientWidth: 1600, clientHeight: 900 } } as THREE.WebGLRenderer;

  it('looks ten times a second, names nobody while the game is held, and pins the plate over the head', () => {
    registerVillagerMob('wat', 12, -8);
    useGameStore.setState({ villagers: [somebody('wat', { name: 'Wat' })] });
    const ground = homeGroundY(12, -8);
    camera.position.set(12, ground + 1.6, -3);
    camera.lookAt(12, ground + 1.6, -8);
    camera.updateMatrixWorld(true);
    const timer = { current: 0 };
    readAim(game(), camera, timer, false, 1 / 60);
    expect(aimState.target).toMatchObject({ key: 'villager:wat', name: 'Wat', standing: 'friendly', height: ground + 1.8 });
    pinNameplate(camera, gl);
    expect([aimState.screen.x, aimState.screen.y < 450, aimState.screen.vis]).toEqual([expect.closeTo(800, 3), true, true]);

    // they walk out of the crosshair, and the next look but one says so
    villagerMobs.wat.x = 20;
    readAim(game(), camera, timer, false, 1 / 60);
    expect(aimState.target?.name).toBe('Wat');
    readAim(game(), camera, timer, false, 0.1);
    expect(aimState.target).toBeNull();
    pinNameplate(camera, gl);
    expect(aimState.screen.vis).toBe(false);

    villagerMobs.wat.x = 12;
    readAim(game(), camera, timer, true, 0.2);
    expect(aimState.target).toBeNull();
  });

  describe('of a foe', () => {
    /** who the crosshair names, seen from `eye` with the look on (x, y, z) */
    const named = (eye: [number, number, number], x: number, y: number, z: number): string | null => {
      camera.position.set(...eye);
      camera.lookAt(x, y, z);
      camera.updateMatrixWorld(true);
      readAim(game(), camera, { current: 0 }, false, 1 / 60);
      return aimState.target?.kind ?? null;
    };
    const spawn = (x: number, z: number, world: string | null = null) => {
      useEnemyStore.getState().spawn('bandit', x, z, false, undefined, false, false, 1, false, world);
      return useEnemyStore.getState().enemies.at(-1)!;
    };
    const wall = (z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id: 'w', type: 'stonewall', x: 0, z, rot: 0, built: 1, ...over });
    beforeEach(() => {
      useEnemyStore.getState().clear();
      useGameStore.setState({ buildings: [] });
      Object.assign(playerState, { x: 0, y: 0, z: 0 });
    });

    it('is not given behind a hill or a wall, where no shot reaches him, but is once he comes out from behind it', () => {
      const e = spawn(0, -20), eye: [number, number, number] = [0, 1.6, 0];
      expect(named(eye, 0, 1.2, -20)).toBe('bandit');
      layHomeGround(new THREE.Group().add(block(0, -12, 3, 3, 5)));
      expect(named(eye, 0, 1.2, -20)).toBeNull();
      e.mob.x = 9;
      expect(named(eye, 9, 1.2, -20)).toBe('bandit');
      layHomeGround(null);
      useGameStore.setState({ buildings: [wall(-10)] });
      e.mob.x = 0;
      expect(named(eye, 0, 1.2, -20)).toBeNull();
      // one of your own is, as ever: that gives nothing away
      useEnemyStore.getState().clear();
      registerVillagerMob('wat', 0, -20);
      useGameStore.setState({ villagers: [somebody('wat', { name: 'Wat' })] });
      expect(named(eye, 0, 1.2, -20)).toBe('villager');
    });

    it('is given over the shoulder of a player with his back to a wall, for all that the camera is behind it', () => {
      spawn(0, -8);
      const behind: [number, number, number] = [0.4, 2.4, 4]; // the chase camera, on the far side of the wall
      useGameStore.setState({ buildings: [wall(2)] });
      expect(named(behind, 0, 1.2, -8)).toBe('bandit');
      useGameStore.setState({ buildings: [wall(-4)] });
      expect(named(behind, 0, 1.2, -8)).toBeNull();
    });

    it('is not given out of a room, whose walls the land outside knows nothing of, but is within it; nor kept once nobody looks any more', () => {
      spawn(0, -20);
      const eye: [number, number, number] = [0, 1.6, 0];
      expect(named(eye, 0, 1.2, -20)).toBe('bandit');
      useGameStore.setState({ interior: 'hall' });
      expect(named(eye, 0, 1.2, -20)).toBeNull();
      // …but one who has come into it is
      const { x, z } = pocketFor('keep', 'hall');
      useGameStore.setState({ buildings: [wall(0, { id: 'hall', type: 'keep' })] });
      Object.assign(playerState, { x, z: z - 2 });
      const there = spawn(x, z + 1);
      expect(named([x, 1.6, z - 2], x, 1.2, z + 1)).toBe('bandit');
      there.mob.z = z + 14;
      expect(named([x, 1.6, z - 2], x, 1.2, z + 14)).toBeNull();
      Object.assign(playerState, { x: 0, z: 0 });
      useGameStore.setState({ interior: null, buildings: [] });
      named(eye, 0, 1.2, -20);
      aimState.screen.vis = true;
      dropAim();
      expect([aimState.target, aimState.screen.vis]).toEqual([null, false]);
    });

    it('goes by the ground and the walls of the world he is in', () => {
      const e = spawn(0, -20, RUINS);
      e.mob.standY = 15;
      Object.assign(playerState, { y: 15 });
      mountGround(RUINS, plate(0, 15, 0, 60));
      useGameStore.setState({ destination: RUINS, buildings: [wall(-10)] }); // (a wall at home)
      expect(named([0, 16.6, 0], 0, 16.2, -20)).toBe('bandit');
      useGameStore.setState({ buildings: [wall(-10, { world: RUINS, y: 15 })] });
      expect(named([0, 16.6, 0], 0, 16.2, -20)).toBeNull();
    });
  });
});
