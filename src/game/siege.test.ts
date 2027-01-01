import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { shotAt } from '@/testing/siege';
import { newEngine } from './engines';
import { flashesIn, type FlashKind } from './flashes';
import { burst, detonate, fireEngine, letFly, ramCheck, reloading, stepShots, useSiegeStore } from './siege';
import { KEEP_SOCKETS } from './data/keep';
import { useGameStore } from './store/gameStore';
import { runSessionResetHooks } from './store/sessionHooks';
import type { CharacterConfig, PlacedBuilding } from './types';
import { gameClock } from './clock';

// Wave 66 (G-01) · what an engine's loosing and a ram's blow sound like.
const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
let sounds: string[] = [];
/** G-16b · where each positional sound was played */
let placed: string[] = [];
let now = 100_000;

beforeEach(() => {
  vi.spyOn(gameClock, 'now').mockImplementation(() => now);
  vi.spyOn(audio, 'play').mockImplementation(((name: string) => { sounds.push(name); return null; }) as never);
  vi.spyOn(audio, 'playAt').mockImplementation(((name: string, x: number, z: number) => { placed.push(`${name}@${x},${z}`); }) as never);
  game().newGame(HERO);
  useGameStore.setState({ notify: () => {} } as never);
  sounds = [];
  placed = [];
});
afterEach(() => { vi.restoreAllMocks(); });

const engine = (type: string, over: Partial<PlacedBuilding> = {}) => ({ id: `e_${type}`, type, x: 7, z: -3, rot: 0, built: 1, ...over }) as PlacedBuilding;

describe('the sound of a siege blow', () => {
  it('is that of an arm, a bow or powder, by what throws: heard where the engine stands', () => {
    const heard = (type: string) => {
      placed = [];
      game().addItems({ stone: 1 });
      expect(fireEngine(engine(type), true)).toBe(true);
      return placed;
    };
    // (Cedric's siege tower throws a barrel with an arm)
    for (const type of ['oc6096-4', 'oc6032b2', 'oc1289', 'oc6096-3', 'oc6096b3']) expect(heard(type), type).toEqual(['trebuchet@7,-3']);
    for (const type of ['oc4806b2', 'oc4801', 'oc6098-5']) expect(heard(type), type).toEqual(['crossbow@7,-3']);
    for (const type of ['cannon', 'oc6096b4', 'signal_cannon']) expect(heard(type), type).toEqual(['cannon@7,-3']);
    expect(sounds).toEqual([]);
  });

  it('is a thud where a bolt comes down, and an explosion where anything else does', () => {
    for (const [type, heard] of [['oc4801', 'thud'], ['oc6096-4', 'explosion'], ['oc6096b3', 'explosion'], ['cannon', 'explosion']]) {
      placed = [];
      burst(shotAt(3, 4, { load: { type, nth: 0, scale: 1, look: 0, swing: 0 } }));
      expect(placed, type).toEqual([`${heard}@3,4`]);
    }
  });

  it('goes up in fire if there is powder in it, and so does what a cannon is loaded with', () => {
    const lit = (kind: FlashKind) => flashesIn(null, kind).map(({ x, z }) => [x, z]);
    for (const [type, fire] of [['oc4801', false], ['oc6096-4', false], ['oc6096b3', true], ['cannon', true]] as const) {
      runSessionResetHooks();
      burst(shotAt(3, 4, { load: { type, nth: 0, scale: 1, look: 0, swing: 0 } }));
      expect(lit('burst'), type).toEqual(fire ? [[3, 4]] : []);
    }
    letFly(newEngine('oc6096-4', { x: 7, y: 0, z: -3 }, 0), { byPlayer: false });
    expect(lit('muzzle')).toEqual([]);
    letFly(newEngine('cannon', { x: 7, y: 0, z: -3 }, 0), { byPlayer: false });
    // (before the cannon, which looks to the north)
    const [[x, z]] = lit('muzzle');
    expect([Math.abs(x - 7) < 0.5, z < -3, z > -7]).toEqual([true, true, true]);
    useGameStore.setState({ buildings: [], notify: () => {} } as never);
    detonate({ id: 'c1', type: 'l248901', x: 30, z: 30, rot: 0, built: 1 } as PlacedBuilding);
    expect(lit('charge')).toEqual([[30, 30]]);
  });

  it('comes when it has left its arm, and not before: from an engine down in a pit, too', () => {
    letFly(newEngine('oc6096-4', { x: 7, y: -9, z: -3 }, 0), { byPlayer: false });
    const [{ wait }] = useSiegeStore.getState().shots;
    now += wait * 1000 - 5;
    stepShots();
    expect(placed).toEqual(['trebuchet@7,-3']);
    now += 10;
    stepShots();
    expect(placed.length).toBe(2);
  });

  it('lands each ram blow with the battering ram, on a gate and on a wall', () => {
    const gate = { id: 'g1', type: 'gate', x: 10, z: 10, rot: 0, built: 1 } as PlacedBuilding;
    const wall = { id: 'w1', type: 'wall', x: -10, z: -10, rot: 0, built: 1 } as PlacedBuilding;
    const rammed: string[] = [], notes: string[] = [];
    useGameStore.setState({
      buildings: [gate, wall], gateOpen: { g1: false }, damageBuilding: (id: string) => rammed.push(id), notify: (text: string) => notes.push(text),
    } as never);
    ramCheck('ram1', { x: 10, z: 11, yaw: 0, long: 1.2 });
    expect(sounds).toEqual(['ram', 'drawbridge']); // the blow, then the gate swinging open (toggleGate's own)
    expect(game().gateOpen.g1).toBe(true);
    expect(notes).toEqual(['The ram breaks the gate open!']); // (and not that he opened it)
    now += 1000;
    ramCheck('ram1', { x: -10, z: -11, yaw: Math.PI, long: 1.2 });
    expect(sounds.slice(2)).toEqual(['ram']);
    expect(rammed).toEqual(['w1']);
  });

  it('lands a ram blow on the keep with the battering ram too', () => {
    const north = KEEP_SOCKETS.find((s) => s.id === 'n')!;
    const hit: string[] = [];
    useGameStore.setState({
      // a finished north run: since wave 68 the ram passes a socket with nothing standing on it by
      keep: { x: 50, z: 50, y: 0, parts: { n: 'wall_crenel' }, built: { n: 1 } }, buildings: [],
      damageSitePart: (site: string, id: string) => hit.push(`${site}:${id}`), // wave 67: the keep is socket site 'keep'
    } as never);
    now += 1000;
    ramCheck('ram1', { x: 50 + north.x, z: 50 + north.z + 0.5, yaw: 0, long: 1.2 });
    expect(sounds).toEqual(['ram']);
    expect(hit).toEqual(['keep:n']);
  });
});

describe('a siege engine that has just loosed', () => {
  const stones = () => game().inventory.stone ?? 0;
  /** whether it looses now, and the stones that are left */
  const fired = (b: PlacedBuilding) => [fireEngine(b, true), stones()];
  beforeEach(() => useGameStore.setState({ inventory: { ...game().inventory, stone: 5 } }));

  it('does not loose again, nor take a stone, until its arm is back with another on it', () => {
    const b = engine('oc6096-4');
    expect([reloading(b), ...fired(b)]).toEqual([false, true, 4]);
    now += 1100;
    expect([reloading(b), ...fired(b)]).toEqual([true, false, 4]);
    now += 100;
    expect([reloading(b), ...fired(b)]).toEqual([false, true, 3]);
    expect(useSiegeStore.getState().shots.length).toBe(2);
  });

  it('that has two bows looses the other at once, and then neither', () => {
    const b = engine('oc4801');
    expect([fired(b), fired(b), fired(b)]).toEqual([[true, 4], [true, 3], [false, 3]]);
    now += 1200;
    expect(fired(b)).toEqual([true, 2]);
  });

  it('is not the same one in another session, where nothing of the last is in the air either', () => {
    const b = engine('oc6096-4');
    expect(fired(b)).toEqual([true, 4]);
    runSessionResetHooks();
    expect([useSiegeStore.getState().shots, reloading(b)]).toEqual([[], false]);
  });

  it('without a stone looses nothing', () => {
    useGameStore.setState({ inventory: { stone: 0 } } as never);
    expect(fired(engine('oc6096-4'))).toEqual([false, 0]);
    expect(useSiegeStore.getState().shots).toEqual([]);
  });
});
