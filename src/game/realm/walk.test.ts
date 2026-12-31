// The player in the realm: over the river, up to a land that is not there yet and into one that is, and what goes with them.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cartState } from '../carts';
import { STEP_UP } from '../playerPhysics/body';
import { collide } from '../playerPhysics/collide';
import { floorUnder } from '../playerPhysics/floor';
import { BRIDGE, countryY, FORDS, WATER } from './country';
import { isLaid, layLand, standIn, takeUpLand } from '../ground';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import type { PlacedBuilding } from '../types';
import { plate } from '@/testing/ground';
import { begin, game } from '@/testing/session';
import { drawnFor, placesAbout } from './about';
import { beforeGate, CHALLENGE_GATES, comeBy, wayBack } from './challengeGates';
import { onCrossing } from './crossing';
import { GATES } from './lines.data';
import { LOTS, placeOn } from './plan';
import { lengthOfRoute, routeBetween } from './routes';
import { SIGNPOSTS } from './signposts';
import { stepRealm } from './walk';
import { treesNear } from './woods';

/** so many metres on foot, or in the saddle, from (x, z) along (dx, dz): where they end */
function walk(x: number, z: number, dx: number, dz: number, metres: number, riding = false): { x: number; z: number; y: number; high: number; low: number } {
  const step = 0.1, long = Math.hypot(dx, dz);
  Object.assign(playerState, { x, z, pendingTeleport: null });
  let y = floorUnder(game(), x, z, 50, riding).y, high = y, low = y;
  for (let gone = 0; gone < metres; gone += step) {
    ({ nx: x, nz: z } = collide(game(), riding, { x, y, z }, x + (dx / long) * step, z + (dz / long) * step));
    const floor = floorUnder(game(), x, z, y, riding).y;
    y = floor > y ? y + Math.min(floor - y, STEP_UP) : floor;
    [high, low] = [Math.max(high, y), Math.min(low, y)];
    Object.assign(playerState, { x, y, z });
    stepRealm(x, z);
  }
  return { x, z, y, high, low };
}
const PLACE = 'template-02', { x: MIDDLE_X, z: MIDDLE_Z, halfX, halfZ } = LOTS[PLACE], [GATE_X, GATE_Z] = GATES[PLACE];
const lay = (): void => { const land = new THREE.Group().add(plate(MIDDLE_X, 0, MIDDLE_Z, Math.max(halfX, halfZ))); land.updateMatrixWorld(true); layLand(PLACE, land); };

beforeEach(() => { begin(); standIn(null); });
afterEach(() => {
  for (const place of Object.keys(LOTS)) if (isLaid(place)) takeUpLand(place);
  Object.assign(cartState, { pushingId: null, hitchedId: null });
  begin();
  standIn(null);
});

describe('out in the open country', () => {
  it('one goes over the river by its bridge, on foot and in the saddle, and dry', () => {
    const ahead = { x: -Math.sin(BRIDGE.yaw), z: -Math.cos(BRIDGE.yaw) };
    for (const riding of [false, true]) for (const way of [1, -1]) {
      const end = walk(BRIDGE.x - ahead.x * 24 * way, BRIDGE.z - ahead.z * 24 * way, ahead.x * way, ahead.z * way, 52, riding);
      expect((end.x - BRIDGE.x) * ahead.x * way + (end.z - BRIDGE.z) * ahead.z * way, `${riding} ${way}`).toBeGreaterThan(22);
      expect(end.low).toBeGreaterThan(WATER);
      expect(end.high).toBeGreaterThan(0.5); // (up on its deck)
    }
  });

  it('nobody gets through the river elsewhere but by a ford, nor out to sea', () => {
    const over = walk(BRIDGE.x - 40, BRIDGE.z - 60, 1, 0.2, 90), ford = walk(FORDS[0].x - 40, FORDS[0].z, 1, 0, 90);
    expect(over.x).toBeLessThan(BRIDGE.x + 12);
    expect(ford.x).toBeGreaterThan(FORDS[0].x + 30);
    const out = walk(-2150, 400, -1, 0, 400);
    expect(countryY(out.x, out.z)).toBeGreaterThan(WATER - 1.2);
  });

  it('the trunks of the woods stop them, wherever they are', () => {
    const [tree] = treesNear(-900, 60, 200);
    Object.assign(playerState, { x: tree.x - 6, z: tree.z });
    const end = walk(tree.x - 6, tree.z, 1, 0, 12);
    expect(Math.abs(end.x - (tree.x + 6)) > 0.5 || Math.abs(end.z - tree.z) > 0.3).toBe(true);
  });

  it('home has no edge any more', () => {
    const end = walk(-150, -120, -1, -0.4, 120);
    expect(end.x).toBeLessThan(-230);
    expect(game().destination).toBeNull();
  });
});

describe('over the edge of a place', () => {
  it('one comes only once its land is there', () => {
    const stopped = walk(GATE_X - 30, GATE_Z, 1, 0, 60);
    expect([stopped.x < GATE_X + 0.2, game().destination]).toEqual([true, null]);
    lay();
    const through = walk(GATE_X - 30, GATE_Z, 1, 0, 60);
    expect([through.x > GATE_X + 28, game().destination]).toEqual([true, PLACE]);
  });

  it('is to be in that place from a few metres on, and out of it again likewise', () => {
    lay();
    walk(GATE_X - 5, GATE_Z, 1, 0, 6);
    expect(game().destination).toBeNull();
    walk(GATE_X - 5, GATE_Z, 1, 0, 12);
    expect(game().destination).toBe(PLACE);
    walk(GATE_X + 7, GATE_Z, -1, 0, 9);
    expect(game().destination).toBe(PLACE);
    walk(GATE_X + 7, GATE_Z, -1, 0, 14);
    expect(game().destination).toBeNull();
  });

  it('counts as a visit, once with a gift, and takes the cart along; whoever goes with them is told', () => {
    lay();
    const said: string[] = [], told: (string | null)[] = [], before = { ...game().inventory };
    onCrossing((to) => told.push(to));
    const cart = { id: 'cart', type: 'cart', x: GATE_X, z: GATE_Z, rot: 0, built: 1, world: null } as unknown as PlacedBuilding;
    useGameStore.setState({ notify: (text: string) => { said.push(text); }, buildings: [cart] });
    cartState.hitchedId = 'cart';
    walk(GATE_X - 5, GATE_Z, 1, 0, 14);
    expect([game().visitedWorlds, game().buildings[0].world, told]).toEqual([[PLACE], PLACE, [PLACE]]);
    expect(said.at(-1)).toBe('You come to the Tourney Grounds.');
    const first = { ...game().inventory };
    expect(first).not.toEqual(before);
    walk(GATE_X + 7, GATE_Z, -1, 0, 16);
    walk(GATE_X - 5, GATE_Z, 1, 0, 14);
    expect([game().inventory, game().buildings[0].world, told]).toEqual([first, PLACE, [PLACE, null, PLACE]]);
  });

  it('does not happen to whoever is indoors, or on the way to somewhere else', () => {
    lay();
    useGameStore.setState({ interior: 'hut' });
    stepRealm(MIDDLE_X, MIDDLE_Z);
    useGameStore.setState({ interior: null });
    playerState.pendingTeleport = { x: 0, z: 0, yaw: 0 };
    stepRealm(MIDDLE_X, MIDDLE_Z);
    playerState.pendingTeleport = null;
    useGameStore.setState({ destination: 'arena' });
    stepRealm(MIDDLE_X, MIDDLE_Z);
    expect(game().destination).toBe('arena');
  });
});

describe('what one sees from where one is', () => {
  it('is home, and a place from before its edge on until it is well behind', () => {
    expect(placesAbout(0, 0)).toEqual([null]);
    expect(placesAbout(-250, 150)).toEqual([null, 'template-05']);
    expect(placesAbout(GATE_X - 280, GATE_Z)).toContain(PLACE);
    expect(placesAbout(GATE_X - 330, GATE_Z)).not.toContain(PLACE);
    expect(placesAbout(GATE_X - 330, GATE_Z, [PLACE])).toContain(PLACE);
    expect(placesAbout(MIDDLE_X, MIDDLE_Z)).not.toContain(null);
    const was = placesAbout(0, 0);
    expect(placesAbout(1, 1, was)).toBe(was);
  });
  it('is always the place one is in, behind a door that alone, and far out in the country not home', () => {
    expect([drawnFor('arena', [null]), drawnFor(PLACE, [null]), drawnFor(PLACE, [PLACE, null]), drawnFor(null, [PLACE])]).toEqual([['arena'], [PLACE], [PLACE, null], [PLACE]]);
  });
});

describe('the ways by road', () => {
  it('lead from home to every place there is, and to be, and back', () => {
    for (const place of Object.keys(GATES)) {
      const there = routeBetween(null, place)!, back = routeBetween(place, null)!;
      expect(there.at(-1), place).toEqual(GATES[place]);
      expect(lengthOfRoute(back)).toBeCloseTo(lengthOfRoute(there), 6);
      expect(lengthOfRoute(there)).toBeLessThan(2300);
    }
    expect([routeBetween(PLACE, PLACE), routeBetween(null, 'arena')]).toEqual([[GATES[PLACE], GATES[PLACE]].slice(0, 1), null]);
  });
  it('have a signpost before every place that a road goes to, which stands in the open and by the road', () => {
    expect(SIGNPOSTS.map(({ place }) => place)).toEqual(Object.keys(LOTS).filter((place) => place in GATES));
    for (const { x, z, place } of SIGNPOSTS) expect([placeOn(x, z), Math.hypot(x - GATES[place][0], z - GATES[place][1]) < 20]).toEqual([null, true]);
  });
});

describe("the gates to Richard's challenge grounds", () => {
  it('stand by the road to his Tourney Grounds, the first nearest to home', () => {
    const far = CHALLENGE_GATES.map(({ x, z }) => Math.hypot(x, z));
    expect(far).toEqual([...far].sort((a, b) => a - b));
    for (const { x, z } of CHALLENGE_GATES) expect(countryY(x, z)).toBeGreaterThan(0);
  });
  it('are the way back out for whoever has gone in there, and nobody else', () => {
    const [gate] = CHALLENGE_GATES;
    game().travelTo(gate.ground);
    comeBy(gate.ground);
    expect([wayBack(gate.ground), wayBack('challenge-2'), wayBack(null)]).toEqual([gate, undefined, undefined]);
    game().returnHome();
    expect(playerState.pendingTeleport).toEqual(beforeGate(gate));
    game().travelTo(gate.ground);
    game().returnHome();
    expect(Math.abs(playerState.pendingTeleport!.x)).toBeLessThan(40);
  });
});

