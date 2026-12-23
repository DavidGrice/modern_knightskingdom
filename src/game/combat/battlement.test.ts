// F-20 · "on a battlement" is measured from the ground under the player (playerState.groundY), not from 0: the rule, the
// damage it multiplies, and the walk that publishes the ground — at home on open ground, on raised ground and on the
// keep's wall-walk, and at a destination on its bake, 13-16 m up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { fireArrow, fireBolt, onBattlement, useBoltStore } from '@/game/combat';
import { standBeforeKing, walk } from '@/game/playerPhysics/locomotion';
import { newFloorTrack } from '@/game/playerPhysics/vertical';
import { homeGroundY, registerHomeGroundRoot } from '@/components/world/TemplateWorld';
import { TERRAIN_REGIONS } from '@/game/data/terrainRegions';
import { KEEP_SOCKETS } from '@/game/data/keep';
import { EYE_HEIGHT } from '@/game/data/world';
import { mountedRegion, mountedRoot, resetTemplateGroundFallback } from '@/game/templateGround';
import { playerState, resetPlayerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig } from '@/game/types';

const HERO: CharacterConfig = { name: 'Archer', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({ notify: () => {}, nodes: [], buildings: [] } as never);
  resetPlayerState();
  useBoltStore.setState({ bolts: [] });
});
afterEach(() => {
  mountedRegion.current = null;
  mountedRoot.current = null;
  resetTemplateGroundFallback();
  resetPlayerState();
  vi.restoreAllMocks();
});

/** one frame of the real walk, the player standing still at (x, z) with his feet at `feet`; his height published after
 *  it as publishPlayerState does */
const frame = (x: number, z: number, feet: number) => {
  const pos = { current: new THREE.Vector3(x, feet + EYE_HEIGHT, z) };
  walk(game(), {}, () => false, pos, { current: 0 }, { current: new THREE.Vector3() }, { current: true }, { current: true },
    { current: newFloorTrack() }, { current: 1 }, { current: 0 }, 1 / 60);
  playerState.x = pos.current.x;
  playerState.z = pos.current.z;
  playerState.y = pos.current.y - EYE_HEIGHT;
  return pos.current;
};

describe('on a battlement', () => {
  it('is standing more than 1.75 m above the ground under him, wherever that ground lies', () => {
    const at = (y: number, groundY: number) => { Object.assign(playerState, { y, groundY }); return onBattlement(); };
    expect([at(0, 0), at(1.0, 0), at(3.6, 0), at(4.2, 0)]).toEqual([false, false, true, true]); // home: level, a crate, the walk, a tower
    expect([at(14.33, 14.33), at(15.69, 15.69)]).toEqual([false, false]); // a destination's bake: the ground, not a wall
    expect([at(3.0, 3.0), at(6.6, 3.0)]).toEqual([false, true]); // a hill at home; a wall-walk on one
  });

  it('multiplies a bolt\'s and an arrow\'s damage by 1.25 — on the keep\'s walk, and not on a destination\'s ground', () => {
    const shoot = () => {
      useGameStore.setState({ inventory: { ...game().inventory, crossbow: 1, bolt: 1, longbow: 1, arrow: 1 } });
      expect([fireBolt(), fireArrow(1)]).toEqual([true, true]);
      return useBoltStore.getState().bolts.splice(-2).map((b) => b.damage);
    };
    Object.assign(playerState, { y: 14.33, groundY: 14.33 });
    expect(shoot()).toEqual([7, 16]);
    Object.assign(playerState, { y: 3.6, groundY: 0 });
    expect(shoot()).toEqual([8.75, 20]);
  });
});

describe("the walk publishes the ground under him (playerState.groundY)", () => {
  it('at home: the terrain, on open ground and on a hill — never a battlement there', () => {
    frame(0, 26, homeGroundY(0, 26));
    expect(playerState.groundY).toBeCloseTo(homeGroundY(playerState.x, playerState.z), 6);
    expect(onBattlement()).toBe(false);
    // and on a hill: a plateau 3 m up over the North Downs, registered as the game registers its knolls (homeGroundY
    // raycasts them; nothing is mounted in a test)
    const [downs] = TERRAIN_REGIONS;
    const hill = new THREE.Mesh(new THREE.PlaneGeometry(downs.half * 2, downs.half * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
    hill.position.set(downs.x, 3, downs.z);
    hill.updateMatrixWorld(true);
    registerHomeGroundRoot(hill);
    try {
      expect(homeGroundY(downs.x, downs.z)).toBeCloseTo(3, 6);
      frame(downs.x, downs.z, 3);
      expect([playerState.x, playerState.z]).toEqual([downs.x, downs.z]);
      expect(playerState.y).toBeCloseTo(3, 2);
      expect(playerState.groundY).toBeCloseTo(3, 6);
      expect(onBattlement()).toBe(false); // on main: true, and every shot 1.25 times its damage
    } finally {
      registerHomeGroundRoot(null);
    }
  });

  it("at home on the keep's wall-walk: the terrain under the wall, not the walk — a battlement", () => {
    const wall = KEEP_SOCKETS.find((s) => s.kind === 'wall')!;
    useGameStore.setState({
      keep: { x: 100, z: -100, y: 0, parts: { [wall.id]: 'wall_crenel' }, built: { [wall.id]: 1 } },
    } as never);
    frame(100 + wall.x, -100 + wall.z, 3.6);
    expect(playerState.y).toBeCloseTo(3.6, 2);
    expect(playerState.groundY).toBeCloseTo(homeGroundY(playerState.x, playerState.z), 6);
    expect(onBattlement()).toBe(true);
  });

  it("at a destination: its bake, 13-16 m up — and before it has mounted, his own feet: no battlement either way", () => {
    const at = { x: 1544.66, z: 937.4 }; // The River Landing's arrival
    useGameStore.setState({ destination: 'template-03' });
    frame(at.x, at.z, 14.33);
    expect(playerState.groundY).toBeCloseTo(14.33, 6); // nothing mounted yet: his feet
    expect(onBattlement()).toBe(false);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
    ground.position.set(at.x, 14.33, at.z);
    ground.updateMatrixWorld(true);
    mountedRoot.current = ground;
    mountedRegion.current = 'template-03';
    frame(at.x, at.z, 14.33);
    expect(playerState.groundY).toBeCloseTo(14.33, 6);
    expect(playerState.y).toBeCloseTo(14.33, 2);
    expect(onBattlement()).toBe(false); // on main: true
  });

  it("before the King for a ceremony, held still with no step to publish it: the bake's ground he is stood on — no battlement", () => {
    const at = { x: 1544.66, z: 937.4 };
    frame(0, 0, 0); // his last step, at home
    expect(playerState.groundY).toBeCloseTo(0, 6);
    useGameStore.setState({ destination: 'template-03' });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
    ground.position.set(at.x, 14.33, at.z);
    ground.updateMatrixWorld(true);
    mountedRoot.current = ground;
    mountedRegion.current = 'template-03';
    const pos = { current: new THREE.Vector3(at.x, EYE_HEIGHT, at.z) }; // where a relocation leaves him
    standBeforeKing(game(), pos, { current: false }, { current: new THREE.Vector3() });
    playerState.y = pos.current.y - EYE_HEIGHT; // as publishPlayerState does
    expect(playerState.y).toBeCloseTo(14.33, 2);
    expect(playerState.groundY).toBeCloseTo(14.33, 6);
    expect(onBattlement()).toBe(false); // before: true — the home ground, 14 m under him
  });
});
