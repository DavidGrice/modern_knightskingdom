import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { plate } from '@/testing/ground';
import { useEnemyStore } from '@/game/combat';
import { NPC_BY_ID } from '@/game/data/npcs';
import { MOUNT_SEAT_Y } from '@/game/data/enemies';
import { defenderState, registerDefender } from '@/game/defenders';
import { worldEnv } from '@/game/env';
import { homeGroundY, mountGround, unmountGround } from '@/game/ground';
import { useGameStore } from '@/game/store/gameStore';
import { aimState } from '@/game/targeting';
import type { CharacterConfig, Villager } from '@/game/types';
import { registerVillagerMob, resetVillagerMobs, villagerMobs } from '@/game/villagerMobs';
import { peopleHere, pinNameplate, readAim } from './aimReadout';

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
      x: 2444, z: 1072, feet: 7, boxes: { id: String(rider.id), yaw: rider.mob.yaw, y: 7 + MOUNT_SEAT_Y },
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
});
