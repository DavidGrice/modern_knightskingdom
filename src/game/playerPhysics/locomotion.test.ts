// How fast the player gets about on a slope, and how with something in hand: a cart they push or draw along, and the siege
// engine they crew. (Their own steps are vertical.test.ts's and collide.test.ts's.)
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { TAIL } from '@/lib/horses';
import { ownToWorld, wrapAngle } from '@/lib/math';
import { modelName } from '@/lib/modelName';
import { standUpright } from '@/lib/obj/standUpright';
import { UNDER_THE_SEAT } from '@/lib/rig/stances';
import { hasFile, loadGlb } from '@/testing/assets';
import { block, plate, slope } from '@/testing/ground';
import { cartLivePos, cartState, resetCarts } from '../carts';
import { gameClock } from '../clock';
import { combatState, DODGE_SPEED } from '../combat';
import { crewSits, crewState, manEngine } from '../crew';
import { BUILDABLES, BUILDABLE_BY_ID } from '../data/buildables';
import { halvesOf, lookOf, turnToLook } from '../data/fronts';
import { DEFAULT_KEYBINDS } from '../data/keybinds';
import { EYE_HEIGHT } from '../data/world';
import { crewSpot, engineAt } from '../engines';
import { EAST, NORTH, SOUTH } from '../facing';
import { layHomeGround, mountGround, unmountGround } from '../ground';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import { statsAccum } from '../statsAccum';
import { runSessionResetHooks } from '../store/sessionHooks';
import type { PlacedBuilding } from '../types';
import { floorUnder } from './floor';
import { carryCarts, crewEngine, paceOn, stepDown, walk } from './locomotion';
import { newFloorTrack } from './vertical';

const PUSHED = BUILDABLES.filter(({ pushable }) => pushable).map(({ id }) => id);
const DRAWN = BUILDABLES.filter(({ hitches }) => hitches).map(({ id }) => id);
const RAMS = BUILDABLES.filter(({ pushable }) => pushable?.rams).map(({ id }) => id);
const RUINS = 'template-08';
const game = () => useGameStore.getState();
const placed = (over: Partial<PlacedBuilding>): PlacedBuilding => ({ id: 'k1', type: 'warcart', x: 500, z: 500, rot: 0, built: 1, ...over });

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  useGameStore.setState({ buildings: [], buildingHp: {}, destination: null, notify: () => {} } as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  runSessionResetHooks();
  resetCarts();
  layHomeGround(null);
  unmountGround();
  useGameStore.setState({ buildings: [], destination: null });
});

describe('the player on a slope', () => {
  /** They go east at (-40, 0) in another world, on land that rises so many metres with each to the east. A frame of it, and
   *  how far they are and how much of their pace they have. */
  function onSlope(grade: number, { from = -40, held = [] as string[], level = false } = {}) {
    const keys = [DEFAULT_KEYBINDS.moveForward, ...held], height = (x: number) => (level ? Math.max(0, x) : x) * grade;
    const land = new THREE.Group().add(slope(level ? 0 : -100, 100, -10, 10, height(level ? 0 : -100), height(100)));
    if (level) land.add(slope(-100, 0, -10, 10, 0));
    mountGround(RUINS, land);
    useGameStore.setState({ destination: RUINS });
    const pos = { current: new THREE.Vector3(from, height(from) + EYE_HEIGHT, 0) }, track = { current: newFloorTrack() };
    const [yaw, vel, grounded, open, burnt, stepped] = [EAST, new THREE.Vector3(), true, true, 1, 0].map((current) => ({ current }));
    const frame = () => walk(game(), DEFAULT_KEYBINDS, (code) => keys.includes(code), pos, yaw as { current: number }, vel as { current: THREE.Vector3 },
      grounded as { current: boolean }, open as { current: boolean }, track, burnt as { current: number }, stepped as { current: number }, 1 / 60);
    return { frame, pos: pos.current, track: track.current, grounded: grounded as { current: boolean } };
  }
  /** metres a second to the east, once they are in their stride */
  function speedOn(grade: number, held?: string[]): number {
    const { frame, pos } = onSlope(grade, { held });
    for (let i = 0; i < 90; i++) frame();
    const from = pos.x;
    for (let i = 0; i < 60; i++) frame();
    return pos.x - from;
  }

  it('has all of their pace on a gentle one, and less and less of it the steeper it is, up or down', () => {
    expect([0, 0.3, -0.5, 1, -1, 2].map(paceOn)).toEqual([1, 1, 1, 0.625, 0.625, 1 / 2.8].map((pace) => expect.closeTo(pace, 9)));
    for (const grade of [0, 0.5, 1, -1, 2, -2]) expect(speedOn(grade), `${grade}`).toBeCloseTo(4 * paceOn(grade), 2);
    combatState.stamina = combatState.maxStamina;
    expect(speedOn(1, [DEFAULT_KEYBINDS.sprint])).toBeCloseTo(7 * paceOn(1), 2);
  });

  it('counts the way they make into their deeds, and none while they push against a wall', () => {
    const { frame, pos } = onSlope(0);
    const goes = (frames: number) => {
      const from = pos.x;
      statsAccum.distanceMeters = 0;
      for (let i = 0; i < frames; i++) frame();
      return { made: pos.x - from, counted: statsAccum.distanceMeters };
    };
    const free = goes(60);
    expect(free.made).toBeGreaterThan(3);
    expect(free.counted).toBeCloseTo(free.made, 6);
    useGameStore.setState({ buildings: [placed({ type: 'stonewall', x: pos.x + 3, z: 0, rot: 1, world: RUINS })] });
    goes(60); // (up to it)
    const held = goes(60);
    expect([held.made, held.counted]).toEqual([expect.closeTo(0, 3), expect.closeTo(0, 3)]);
    statsAccum.distanceMeters = 0;
  });

  it('comes to that pace by and by where one slope goes over into another, their feet on the ground all the while', () => {
    const { frame, pos, track, grounded } = onSlope(1.4, { from: -4, level: true });
    const paces: number[] = [];
    for (let i = 0; i < 180; i++) { frame(); paces.push(track.pace); expect(grounded.current).toBe(true); }
    expect(pos.x).toBeGreaterThan(2);
    expect([paces[30], paces[179]]).toEqual([1, expect.closeTo(paceOn(1.4), 3)]);
    for (let i = 1; i < paces.length; i++) expect(Math.abs(paces[i] - paces[i - 1])).toBeLessThan(0.08);
  });

  it('is not slowed in a roll', () => {
    const { frame, pos } = onSlope(1);
    for (let i = 0; i < 60; i++) frame();
    const from = pos.x;
    Object.assign(combatState, { dodgeUntil: gameClock.now() + 1000, dodgeDir: { x: 1, z: 0 } });
    for (let i = 0; i < 6; i++) frame();
    combatState.dodgeUntil = 0;
    expect(pos.x - from).toBeCloseTo(DODGE_SPEED / 10, 2);
  });
});

describe('a cart the player has along', () => {
  /** where the cart `k1` is by now, for whoever stands at (x, y, z) and looks along `yaw`: how far ahead of them its middle
   *  is, how far to the left, how much higher than their feet, and the way its front looks */
  function carried(x: number, y: number, z: number, yaw: number, riding = false) {
    const eyes = riding ? 2.72 : EYE_HEIGHT;
    carryCarts(game(), { x, y: y + eyes, z }, yaw, riding, eyes);
    const live = cartLivePos.k1, dx = live.x - x, dz = live.z - z;
    return {
      ahead: -dx * Math.sin(yaw) - dz * Math.cos(yaw), left: -dx * Math.cos(yaw) + dz * Math.sin(yaw), up: live.y - y,
      looks: lookOf(game().buildings[0].type, live.turn),
    };
  }

  it.each(PUSHED)("%s: goes before whoever pushes it, its front the way they go and its rear end at arm's length", (type) => {
    cartState.pushingId = 'k1';
    const { along, across } = halvesOf(type);
    for (const scale of [1, 1.5]) {
      useGameStore.setState({ buildings: [placed({ type, scale })] });
      for (const yaw of [NORTH, 1.2, SOUTH, -2.6]) {
        const { ahead, left, up, looks } = carried(3, 0, -8, yaw);
        // (or all of it at their left hand)
        const aside = BUILDABLE_BY_ID[type].pushable!.atCorner ? across * scale + 0.4 : 0;
        expect([ahead - along * scale, left, up], `${yaw}`).toEqual([expect.closeTo(0.6), expect.closeTo(aside), 0]);
        expect(wrapAngle(looks - yaw), `${yaw}`).toBeCloseTo(0, 9);
      }
    }
  });

  it('is pushed at its corner if it is as tall as a house', () => {
    expect(PUSHED.filter((type) => BUILDABLE_BY_ID[type].pushable!.atCorner)).toEqual(['oc6096-1']);
  });

  it.skipIf(!PUSHED.every((type) => hasFile(BUILDABLE_BY_ID[type].model!)))('leaves whoever pushes it most of the view: over it, or past it (this machine only)', async () => {
    cartState.pushingId = 'k1';
    const eye = new THREE.Vector3(0, EYE_HEIGHT, 0);
    for (const type of PUSHED) {
      useGameStore.setState({ buildings: [placed({ type })] });
      const { ahead, left } = carried(0, 0, 0, NORTH), url = BUILDABLE_BY_ID[type].model!;
      const cart = new THREE.Group().add(standUpright(modelName(url), await loadGlb(url), BUILDABLE_BY_ID[type].made!.unit));
      cart.rotation.y = turnToLook(type, NORTH);
      /** how much of the view is free, from the horizon up, with the cart so far to their left */
      const free = (aside: number) => {
        cart.position.set(-aside, 0, -ahead);
        cart.updateMatrixWorld(true);
        const looks: boolean[] = [];
        for (let up = 0; up <= 20; up += 2) {
          for (let side = -35; side <= 35; side += 2.5) {
            const way = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler((up * Math.PI) / 180, (side * Math.PI) / 180, 0, 'YXZ'));
            looks.push(!new THREE.Raycaster(eye, way).intersectObject(cart).length);
          }
        }
        return looks.filter(Boolean).length / looks.length;
      };
      expect(free(left), type).toBeGreaterThan(0.6);
      if (left) expect(free(0), type).toBeLessThan(0.5); // (which is why)
    }
  });

  it.each(DRAWN)("%s: comes behind whoever draws it, its front towards them, and clear of their horse's tail", (type) => {
    cartState.hitchedId = 'k1';
    useGameStore.setState({ buildings: [placed({ type })] });
    for (const yaw of [NORTH, 1.2, SOUTH, -2.6]) {
      for (const [riding, off] of [[false, 0.8], [true, TAIL + 0.4]] as const) {
        const { ahead, left, looks } = carried(3, 0, -8, yaw, riding);
        expect([-ahead - halvesOf(type).along, left], `${yaw}`).toEqual([expect.closeTo(off), expect.closeTo(0)]);
        expect(wrapAngle(looks - yaw), `${yaw}`).toBeCloseTo(0, 9);
      }
    }
  });

  it('is on the ground where it is by then: ahead of them up a hill at home, and behind them down it', () => {
    layHomeGround(slope(0, 40, -20, 20, 0, 12));
    const hill = (x: number) => Math.max(0, x) * 0.3;
    useGameStore.setState({ buildings: [placed({ type: 'warcart' }), placed({ id: 'k2', type: 'bladecart' })] });
    Object.assign(cartState, { pushingId: 'k1', hitchedId: 'k2' });
    for (const x of [-1, 2, 9, 20]) {
      carryCarts(game(), { x, y: hill(x) + EYE_HEIGHT, z: 0 }, EAST, false, EYE_HEIGHT);
      expect([cartLivePos.k1.x > x, cartLivePos.k2.x < x]).toEqual([true, true]);
      for (const { x: at, y } of [cartLivePos.k1, cartLivePos.k2]) expect(y, `${x}`).toBeCloseTo(hill(at), 5);
    }
  });

  it('goes up a step or a bank before them in another world, but not up a wall', () => {
    cartState.pushingId = 'k1';
    useGameStore.setState({ buildings: [placed({ type: 'warcart', world: RUINS })], destination: RUINS });
    // (its middle is 2.7 m ahead: what lies there)
    for (const [top, up] of [[1, 1], [3.5, 3.5], [4, 0], [12, 0]]) {
      const land = plate(0, 15, 0, 60);
      land.add(block(0, -10, 8, 8, 15 + top, 15));
      mountGround(RUINS, land);
      expect(carried(0, 15, -1, NORTH).up, `${top} m high`).toBeCloseTo(up);
    }
  });

  it('bears nobody where it stood when they took it up', () => {
    useGameStore.setState({ buildings: [placed({ type: 'warcart', x: 0, z: 0 })] });
    const bed = expect.closeTo(1.4, 2), under = () => floorUnder(game(), 0, 0, 1.5, false).y;
    expect(under()).toEqual(bed);
    cartState.pushingId = 'k1';
    expect(under()).toBe(0);
    Object.assign(cartState, { pushingId: null, hitchedId: 'k1' });
    expect(under()).toBe(0);
    cartState.hitchedId = null;
    expect(under()).toEqual(bed);
  });

  it.each(RAMS)('%s: batters what the head of it comes to, however long it is and wherever it is taken', (type) => {
    cartState.pushingId = 'k1';
    const tip = halvesOf(type).along; // (so far ahead of its middle)
    for (const yaw of [NORTH, 2]) {
      // the face of a palisade so far beyond the tip, and the middle of it so far to the side
      for (const [beyond, aside, struck] of [[0.25, 0, true], [0.25, 1.8, true], [0.25, -1.8, true], [0.4, 0, false], [0.25, 3.2, false]] as const) {
        useGameStore.setState({ buildings: [placed({ type })] });
        carried(0, 0, 0, yaw);
        const far = tip + beyond + 0.2, at = ownToWorld({ ...cartLivePos.k1, turn: yaw }, aside, -far);
        useGameStore.setState({ buildings: [placed({ type }), placed({ id: 'w1', type: 'palisade', ...at, yaw })], buildingHp: {} });
        for (let i = 0; i < 20; i++) gameClock.advance(0.05); // (it takes a second between two blows)
        carried(0, 0, 0, yaw);
        expect(game().buildingHp.w1 !== undefined, `${yaw} ${beyond} ${aside}`).toBe(struck);
      }
    }
  });
});

describe('crewing a siege engine', () => {
  const pos = { current: new THREE.Vector3() }, vel = { current: new THREE.Vector3() }, grounded = { current: false };
  /** a frame of whoever looks along `yaw`; `moved`: they have been put elsewhere in it */
  function frame(yaw = 0, moved = false) {
    gameClock.advance(1 / 60);
    stepDown(moved, pos, grounded, vel);
    if (crewState.engineId) crewEngine(game(), pos, { current: yaw }, grounded, vel, { current: 0 }, 1 / 60);
  }
  /** they take up the engine `b` from where they stand, in the air over (7, 9) */
  function man(b: PlacedBuilding) {
    useGameStore.setState({ buildings: [b] });
    pos.current.set(7, 4, 9);
    vel.current.set(0, -3, 0);
    grounded.current = false;
    manEngine(b.id, { x: 7, y: 4, z: 9, grounded: false });
  }

  it('they stand where its crew does, or sit there, with their eyes so much lower; and the ground is what is under that', () => {
    layHomeGround(plate(0, 3, 0, 40));
    for (const [type, sits] of [['oc6096-4', false], ['oc6098b1', false], ['oc4806b2', true], ['oc6032b1', true]] as const) {
      const b = placed({ type, x: 0, z: 0, y: 3 });
      man(b);
      frame(2);
      const { x, y, z, seated } = crewSpot(engineAt(b))!;
      expect([seated, crewSits()], type).toEqual([sits, sits]);
      expect(pos.current.toArray(), type).toEqual([x, expect.closeTo(y + EYE_HEIGHT - (sits ? UNDER_THE_SEAT : 0), 9), z]);
      expect([playerState.groundY, grounded.current, vel.current.y], type).toEqual([expect.closeTo(3), true, 0]);
    }
    expect(crewSpot(engineAt(placed({ type: 'oc6098b1', x: 0, z: 0, y: 3 })))!.y).toBeGreaterThan(5); // (up on its wall)
  });

  it('they are back where they stood when it falls under them, or when they step down, and in the next frame go on from there', () => {
    for (const leave of [
      () => useGameStore.setState({ buildings: [] }), // it is gone
      () => useGameStore.setState({ buildings: [placed({ type: 'oc6096-4', x: 0, z: 0, built: 0, ruin: true })] }), // or a ruin
      () => { crewState.engineId = null; },
    ]) {
      man(placed({ type: 'oc6096-4', x: 0, z: 0 }));
      frame();
      frame();
      expect(pos.current.x).toBeLessThan(6);
      leave();
      frame();
      frame();
      expect([pos.current.toArray(), grounded.current, vel.current.y, crewState.engineId, crewState.from]).toEqual([[7, 4, 9], false, 0, null, null]);
      pos.current.x = 8;
      frame();
      expect(pos.current.x).toBe(8);
    }
  });

  it('they stay where they are put when they are called away from it: knocked out and carried to camp, say', () => {
    man(placed({ type: 'oc6096-4', x: 0, z: 0 }));
    frame();
    crewState.engineId = null;
    pos.current.set(30, 1.6, 31);
    frame(0, true);
    frame();
    expect([pos.current.toArray(), crewState.from]).toEqual([[30, 1.6, 31], null]);
    // nor are they taken back later, if they leave it only after that
    man(placed({ type: 'oc6096-4', x: 0, z: 0 }));
    frame();
    frame(0, true);
    pos.current.set(30, 1.6, 31);
    crewState.engineId = null;
    frame();
    expect(pos.current.toArray()).toEqual([30, 1.6, 31]);
  });

  it('none of it is left when another session starts', () => {
    man(placed({ type: 'oc6096-4', x: 0, z: 0 }));
    frame();
    runSessionResetHooks();
    expect(crewState).toEqual({ engineId: null, loosed: 0, from: null });
    expect(crewSits()).toBe(false);
  });
});
