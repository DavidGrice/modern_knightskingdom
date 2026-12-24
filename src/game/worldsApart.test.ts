import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { peopleHere } from '@/components/fps/aimReadout';
import {
  combatState, fireBolt, foesIn, playerAttack, stepBolt, useBoltStore, useEnemyStore, type EnemyData,
} from './combat';
import { fireSpellBolt } from './combat/projectiles';
import { hideoutSpot, HIDEOUT_AT } from './data/hideouts';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { shoulderApart } from './enemyAi/movement';
import { registerHitbox, unregisterHitbox } from './hitbox';
import { climbTargetFor } from './interaction/climb';
import { findTarget } from './interaction/findTarget';
import { playerState } from './playerState';
import { detonate, explodeBall } from './siege';
import { stationsInReach } from './stations';
import { useGameStore } from './store/gameStore';
import { aimAt } from './targeting';
import { isBuilt, type CharacterConfig, type PlacedBuilding, type ResourceNodeState } from './types';

// The eight worlds lie 300 m apart and are up to 640 m wide, so that what stands in one of them stands at a spot of its
// neighbour as well. Here a band the player has left behind at the Sister Keep, and what he has built there, with the
// player at the Rival Castle on the very same spot: nothing there reaches him, and he reaches nothing there.

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const HERE = 'template-05', NEXT = 'template-06';
const { x: X, z: Z } = hideoutSpot(HIDEOUT_AT[NEXT]);
const game = () => useGameStore.getState();
let boxed: string[] = [];

/** a foe of `world`, `dx` and `dz` from the player: he has a body to be shot, 0.55 to 1.45 m up */
function foe(dx: number, dz: number, world: string | null): EnemyData {
  useEnemyStore.getState().spawn('bandit', X + dx, Z + dz, false, undefined, false, false, 1, false, world);
  const e = useEnemyStore.getState().enemies.at(-1)!;
  registerHitbox(String(e.id), [{ part: 'body', cx: 0, cy: 1, cz: 0, hx: 0.35, hy: 0.45, hz: 0.35 }]);
  boxed.push(String(e.id));
  return e;
}
const piece = (id: string, type: string, world: string | null, dx = 0, dz = 0): PlacedBuilding => ({ id, type, x: X + dx, z: Z + dz, y: 0, rot: 0, built: 1, world });
/** the pieces that stand as they were built */
const whole = () => game().buildings.filter((b) => isBuilt(b) && game().buildingHp[b.id] === undefined).map((b) => b.id);
/** the player armed with these */
const armed = (...items: string[]) => useGameStore.setState({ inventory: { ...game().inventory, ...Object.fromEntries(items.map((item) => [item, 5])) } });

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  Object.assign(playerState, { x: X, y: 0, z: Z, yaw: 0, pitch: 0 }); // (looking north)
  combatState.meleeWeapon = 'sword';
  useBoltStore.setState({ bolts: [] });
  useGameStore.setState({
    destination: HERE, notify: () => {}, buildings: [], nodes: [],
    claimedWorlds: { [HERE]: { x: X, z: Z, groundY: 0 }, [NEXT]: { x: X, z: Z, groundY: 0 } },
  });
});
afterEach(() => {
  boxed.splice(0).forEach(unregisterHitbox);
  vi.restoreAllMocks();
});

describe('a band left behind in the next world', () => {
  it('has its camp in the middle of this one', () => {
    const { origin } = WORLD_DESTINATION_BY_ID[HERE];
    expect(Math.hypot(X - origin.x, Z - origin.z)).toBeLessThan(260); // (the valley here goes 334 m that way)
  });

  it('is not cut by a sword swung there, nor roused by the blow', () => {
    armed('sword');
    const left = foe(0, -1.2, NEXT), here = foe(0, -1.7, HERE), hisFriend = foe(0, -20, HERE);
    const before = here.hp;
    playerAttack();
    expect([left.hp, here.hp < before]).toEqual([left.maxHp, true]);
    expect([left.mob.alertT ?? 0, hisFriend.mob.alertT]).toEqual([0, 12]);
  });

  it('is flown through by a bolt, on its way to the man behind', () => {
    armed('crossbow', 'bolt');
    const left = foe(0, -6, NEXT), here = foe(0, -9, HERE);
    expect(fireBolt()).toBe(true);
    const [bolt] = useBoltStore.getState().bolts;
    for (let i = 0; i < 60 && !bolt.stuck; i++) if (stepBolt(bolt, 1 / 60)) break;
    expect([bolt.world, bolt.stuck?.mobId, left.hp]).toEqual([HERE, here.id, left.maxHp]);
    // and the shaft in the man is not left hanging in the air over the next world, when the player goes there
    expect(stepBolt(bolt, 1 / 60)).toBe(false);
    useGameStore.setState({ destination: NEXT });
    expect(stepBolt(bolt, 1 / 60)).toBe(true);
  });

  it('casts nothing at him that is still in the air when he leaves', () => {
    fireSpellBolt(foe(0, -20, HERE), 3);
    const [spell] = useBoltStore.getState().bolts;
    expect([spell.world, stepBolt(spell, 1 / 60)]).toEqual([HERE, false]);
    useGameStore.setState({ destination: null });
    expect(stepBolt(spell, 1 / 60)).toBe(true);
  });

  it('is spared by a ball or a charge that goes off there, and so is what he has built among them', () => {
    const buildings = [piece('left', 'stonewall', NEXT, 1), piece('here', 'stonewall', HERE, -1)];
    useGameStore.setState({ buildings });
    playerState.x += 100;
    let left = foe(0, -1, NEXT), here = foe(0, 1, HERE);
    explodeBall({ id: 1, pos: { x: X, y: 0.2, z: Z }, vel: { x: 0, y: 0, z: 0 }, byPlayer: true, world: HERE });
    expect([left.hp, here.hp < here.maxHp, whole()]).toEqual([left.maxHp, true, ['left']]);

    useEnemyStore.getState().clear();
    [left, here] = [foe(0, -1, NEXT), foe(0, 1, HERE)];
    const charge = piece('charge', 'oc4804b1', HERE);
    useGameStore.setState({ buildings: [...buildings, charge], buildingHp: {} });
    detonate(charge);
    expect([left.hp, here.hp < here.maxHp, whole()]).toEqual([left.maxHp, true, ['left']]);
  });

  it('is not under the crosshair, whoever stands behind it is', () => {
    foe(0, -5, NEXT);
    const look = () => aimAt({ x: X, y: 1.6, z: Z }, { x: 0, y: 0, z: -1 }, peopleHere(game()))?.key;
    expect(look()).toBeUndefined();
    const here = foe(0, -8, HERE);
    expect(look()).toBe(`enemy:${here.id}`);
  });

  it('shoulders nobody aside', () => {
    const here = foe(0, 0, HERE);
    foe(0.3, 0, NEXT);
    shoulderApart(here);
    expect(here.mob.x).toBe(X);
    foe(0.3, 0, HERE);
    shoulderApart(here);
    expect(here.mob.x).toBeLessThan(X);
  });

  it('is asked for by its own world alone, the fallen with the rest', () => {
    const left = foe(0, -5, NEXT), here = foe(0, 5, HERE), home = foe(0, 0, null);
    left.mob.state = 'dying';
    expect([foesIn(NEXT), foesIn(HERE), foesIn(null), foesIn('template-01')]).toEqual([[left], [here], [home], []]);
  });
});

describe('what the player has built in the next world', () => {
  const tree = (world: string): ResourceNodeState => ({ id: 't1', kind: 'tree', x: X + 4, z: Z, scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null, world });

  it('is not in the way of what he builds there, nor is a tree of that world', () => {
    const placed = (world: string) => {
      useGameStore.setState({ buildings: [piece('w1', 'stonewall', world)], nodes: [tree(world)] });
      return [game().evalPlacement('stonewall', X, Z, 0).y > 0, game().evalPlacement('campfire', X, Z, 0).valid, game().evalPlacement('campfire', X + 4, Z, 0).valid];
    };
    // stacked on the wall? a fire where the wall stands? one where the tree does?
    expect(placed(HERE)).toEqual([true, false, false]);
    expect(placed(NEXT)).toEqual([false, true, true]);
  });

  it('is no bench to work at, no wall to climb, and no part of a blueprint', () => {
    const bench = (world: string) => stationsInReach({ buildings: [piece('b1', 'workbench', world, 1)], destination: HERE }, X, Z);
    expect([bench(HERE), bench(NEXT)]).toEqual([['workbench'], []]);

    const ladder = piece('l1', 'ladder', HERE, 0, 1);
    const climbs = (world: string) => {
      useGameStore.setState({ buildings: [ladder, piece('w1', 'tower', world)] });
      const near = { nearAnything: false };
      climbTargetFor(game(), ladder, near);
      return near.nearAnything;
    };
    expect([climbs(HERE), climbs(NEXT)]).toEqual([true, false]);

    useGameStore.setState({ buildings: [piece('left', 'tower', NEXT, 2), piece('here', 'campfire', HERE)] });
    expect(game().captureBlueprint('camp', X, Z)).toBe(true);
    expect(game().customBlueprints.at(-1)!.pieces.map((p) => p.type)).toEqual(['campfire']);
    useGameStore.setState({ destination: 'template-04' });
    expect(game().captureBlueprint('nothing', X, Z)).toBe(false);
  });

  it("is not taken for the homestead's: a stall there no longer keeps the one at home from trading", () => {
    const stall = { ...piece('s2', 'market_stall', null), x: 150, z: 147.6 };
    const offered = (keeper: string | null) => {
      useGameStore.setState({
        destination: null, buildings: [piece('s1', 'market_stall', HERE), stall],
        villagers: [{ id: 'v1', name: 'Ida', job: 'merchant', world: keeper }],
      });
      const camera = new THREE.PerspectiveCamera();
      camera.position.set(150, 1.6, 150);
      camera.updateMatrixWorld(true);
      const t = findTarget({ camera, pos: { current: camera.position.clone() } }, game());
      return t && [t.id, t.kind, t.actionable];
    };
    expect(offered(null)).toEqual(['s2', 'merchant', true]);
    expect(offered(HERE)).toEqual(['s2', 'merchant', false]); // kept by nobody of the homestead's
  });
});
