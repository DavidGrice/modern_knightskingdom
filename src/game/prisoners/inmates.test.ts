// Prisoners in the jails of the homestead: how somebody goes in, whom one sees there and when, and a jail that falls.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { piece } from '@/testing/foe';
import { foe } from '@/testing/foes';
import { begin, game } from '@/testing/session';
import { captainFallen, leaderOf } from '../captains';
import { useEnemyStore } from '../combat';
import { BUILDABLES, isJail, spotOnPiece, standsAt } from '../data/buildables';
import { INTERIORS, pocketFor } from '../data/interiors';
import { JAILS } from '../data/jails';
import { stepRoads } from '../encounters/director';
import { feetOfFolk, stepFolk, useRoad } from '../encounters/folk';
import { freshHideouts, hideoutOf } from '../hideouts';
import { cellSpots } from '../indoors';
import { rebuildNav } from '../navgrid';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import { runSessionResetHooks } from '../store/sessionHooks';
import type { PlacedBuilding, Prisoner } from '../types';
import { doorOf } from './inmates';
import { placesIn } from './rules';
import { stepPrisoners } from './step';

const CELL = piece('cell', 'oc6094-2', 60, 100), OTHER = piece('tower', 'oc6094b5', 80, 100);
let notes: string[] = [];
const goesOn = (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) { for (const f of seen()) stepFolk(f, 0.05); stepPrisoners(); } };
const stands = (x: number, z: number) => Object.assign(playerState, { x, z, y: 0 });
const prisoner = (id: number, jail: string | null, o: Partial<Prisoner> = {}): Prisoner => ({ id, kind: 'bandit', name: `Man ${id}`, band: null, day: 1, jail, ...o });
const has = (prisoners: Prisoner[], buildings: PlacedBuilding[] = [CELL, OTHER]) => { useGameStore.setState({ prisoners, buildings }); rebuildNav(); };
const seen = () => useRoad.getState().folk;
const named = (id: number) => seen().find((f) => f.name === `Man ${id}`);
/** the spots of a jail one sees somebody at, in the world */
const spotsIn = (jail: PlacedBuilding) => JAILS[jail.type].seen.map((at) => spotOnPiece(standsAt(jail), at));
/** somebody from (x, z), before the player, is locked up in a jail that holds `others` already */
function goesInto(jail: PlacedBuilding, { from: [x, z] = [jail.x + 1, jail.z + 7], others = 0, beside = [] as PlacedBuilding[] } = {}) {
  runSessionResetHooks(); // (nobody is left of the last time)
  stands(x, z + 1);
  has([...Array.from({ length: others }, (_, i) => prisoner(i + 1, jail.id)), prisoner(9, null)], [jail, ...beside]);
  goesOn(0.1);
  const man = named(9)!;
  Object.assign(man, { x, z });
  game().lockUp(jail.id);
  return man;
}

beforeEach(() => {
  for (const heard of ['play', 'playVoice', 'playOnDemand', 'playAt'] as const) vi.spyOn(audio, heard).mockImplementation((() => null) as never);
  notes = [];
  begin({ buildings: [CELL, OTHER], nodes: [], hideouts: freshHideouts(0), notify: ((text: string) => { notes.push(text); }) as never });
  useRoad.setState({ folk: [], things: [], talk: null });
  useEnemyStore.getState().clear();
  rebuildNav();
  stands(60, 90);
  playerState.yaw = 0;
  return () => { vi.restoreAllMocks(); };
});

describe('the jails', () => {
  it('each have a way in, spots behind their bars for all that they hold, and a room', () => {
    // (Richard's, at Challenge Ground V, is no jail of the player's)
    for (const { id: type } of BUILDABLES.filter(({ id }) => isJail(id) && id !== 'c5_jail')) {
      const { before, way, seen: spots } = JAILS[type], jail = piece('j', type, 0, 0);
      for (const { z } of before) expect(z, type).toBeGreaterThan(Math.max(...way.map((step) => step.z)));
      expect(spots.length, type).toBeGreaterThanOrEqual(placesIn(type));
      expect(INTERIORS[type], type).toBeDefined();
      expect(cellSpots(jail).length, type).toBeGreaterThanOrEqual(placesIn(type));
    }
  });

  it.each(['c6_jail', 'oc6094b5'])('of the kind %s have bars across their room, with the prisoners behind them and the first before its door', (type) => {
    const jail = piece('j', type, 0, 0), middle = pocketFor(type, 'j'), { bars, furniture } = INTERIORS[type], spots = cellSpots(jail);
    expect(spots.every(({ z }) => z - middle.z > bars! + 0.4)).toBe(true);
    const door = furniture.find(({ what }) => what === 'barredDoor')!;
    expect(Math.abs(spots[0].x - middle.x - door.x)).toBeLessThan(0.6);
  });
});

describe('whoever has been locked up', () => {
  it('goes round to the door, which stands open for them, and in by it to a spot behind the bars', () => {
    has([prisoner(1, null)]);
    goesOn(0.1);
    const man = named(1)!, [spot] = spotsIn(CELL);
    game().lockUp('cell');
    goesOn(0.1);
    expect([doorOf(CELL), doorOf(OTHER), man.held]).toEqual([1, 0, 'bound']);
    let highest = 0, crossed = false;
    for (let t = 0; t < 15 && doorOf(CELL); t += 0.05) {
      goesOn(0.05);
      highest = Math.max(highest, feetOfFolk(man));
      const door = spotOnPiece(standsAt(CELL), JAILS['oc6094-2'].way[0]);
      crossed ||= Math.hypot(man.x - door.x, man.z - door.z) < 0.3;
    }
    expect([doorOf(CELL), crossed, highest]).toEqual([0, true, spot.y]);
    expect(audio.playAt).toHaveBeenCalledExactlyOnceWith('prison_door', CELL.x, CELL.z, expect.any(Number));
    expect(seen()).toEqual([man]);
    expect([man.x, man.y, man.z, man.held]).toEqual([expect.closeTo(spot.x, 6), spot.y, expect.closeTo(spot.z, 6), undefined]);
    goesOn(2);
    expect([man.x, man.z]).toEqual([expect.closeTo(spot.x, 6), expect.closeTo(spot.z, 6)]);
  });

  it.each(['oc6094-2', 'c6_jail', 'oc6094b5'])('is never out of sight on the way in, however many a jail of the kind %s holds by then', (type) => {
    for (let others = 0; others < JAILS[type].seen.length; others++) {
      const jail = piece('j', type, 60, 100), man = goesInto(jail, { others });
      for (let t = 0; t < 20 && (t < 1 || doorOf(jail)); t += 0.05) {
        goesOn(0.05);
        expect(named(9), `${others} others`).toBe(man);
      }
      const { x, y, z } = spotsIn(jail)[others];
      expect([man.x, man.y, man.z]).toEqual([x, y, z].map((v) => expect.closeTo(v, 6)));
    }
  });

  it('goes round the open door of Richard\'s Jail, and not through it, from wherever they come', () => {
    // (it hangs at the west end of the way in, and swings out to a little past square)
    const jail = piece('j', 'c6_jail', 60, 100), hinge = { x: -1.04, z: 1.2 }, end = { x: -1.41, z: 3.25 };
    const long = Math.hypot(end.x - hinge.x, end.z - hinge.z), along = { x: (end.x - hinge.x) / long, z: (end.z - hinge.z) / long };
    for (const from of [[52, 100], [55, 94], [57, 104], [60, 108], [68, 100]] as [number, number][]) {
      const man = goesInto(jail, { from });
      let nearest = Infinity;
      for (let t = 0; t < 20 && (t < 1 || doorOf(jail)); t += 0.02) {
        stepFolk(man, 0.02);
        stepPrisoners();
        const x = man.x - jail.x - hinge.x, z = man.z - jail.z - hinge.z, at = Math.min(long, Math.max(0, x * along.x + z * along.z));
        nearest = Math.min(nearest, Math.hypot(x - at * along.x, z - at * along.z));
      }
      expect(nearest, `from ${from}`).toBeGreaterThan(0.25); // (0.286 at the least in fifteen hundred walks, no two of which are quite alike)
    }
  });

  it('comes to the door nearer by if something stands before it, and is in there at once if there is no getting to it', () => {
    const jail = piece('j', 'c6_jail', 60, 100), wall = (z: number) => [-2, -1, 0, 1, 2].map((i) => piece(`w${i}`, 'mc005', jail.x + i * 3, jail.z + z));
    let man = goesInto(jail, { from: [57, 104], beside: wall(5.4) });
    goesOn(0.1);
    expect([named(9), doorOf(jail)]).toEqual([man, 1]);
    for (const z of [2.2, 3.4]) {
      vi.mocked(audio.playAt).mockClear();
      man = goesInto(jail, { from: [54, 100], beside: wall(z) });
      goesOn(0.05);
      expect(named(9), `${z}`).not.toBe(man);
      expect([named(9)!.x, named(9)!.z, doorOf(jail)], `${z}`).toEqual([spotsIn(jail)[0].x, spotsIn(jail)[0].z, 0]);
      expect(audio.playAt).toHaveBeenCalledExactlyOnceWith('prison_door', jail.x, jail.z, expect.any(Number));
    }
  });

  it('goes on in when the jail takes a blow or is mended the while, and is in when the player comes out of a house', () => {
    const man = goesInto(CELL);
    goesOn(0.3);
    game().damageBuilding('cell', 1);
    goesOn(0.3);
    useGameStore.setState({ inventory: { ...game().inventory, stone: 99, wood: 99 } });
    game().repairBuilding('cell');
    goesOn(0.3);
    expect([named(9), doorOf(CELL)]).toEqual([man, 1]);
    game().enterInterior('cell');
    stepRoads(0.05);
    stepPrisoners();
    expect([named(9), doorOf(CELL)]).toEqual([undefined, 0]);
    game().exitInterior(); // (he is still in the room, a long way off, as the frame goes on)
    Object.assign(playerState, pocketFor(CELL.type, 'cell'));
    stepRoads(0.05);
    stepPrisoners();
    const within = named(9)!;
    expect([within.x, within.z]).toEqual([spotsIn(CELL)[0].x, spotsIn(CELL)[0].z]);
    Object.assign(playerState, playerState.pendingTeleport, { pendingTeleport: null });
    stepPrisoners();
    expect(named(9)).toBe(within);
  });

  it('is not led in by somebody else: the next can be, meanwhile, at another jail', () => {
    has([prisoner(1, null)]);
    goesOn(0.1);
    game().lockUp('cell');
    goesOn(0.1);
    useGameStore.setState((s) => ({ prisoners: [...s.prisoners, prisoner(2, null)] }));
    goesOn(0.1);
    game().lockUp('tower');
    goesOn(0.1);
    expect([doorOf(CELL), doorOf(OTHER), seen().length]).toEqual([1, 1, 2]);
  });
});

describe('the prisoners', () => {
  it('are seen behind the bars by whoever comes near, looking out, and by nobody who is far off or in another world', () => {
    stands(60, 300);
    has([prisoner(1, 'cell'), prisoner(2, 'tower')]);
    goesOn(0.1);
    expect(seen()).toEqual([]);
    stands(60, 90);
    goesOn(0.1);
    expect(seen().map(({ name, x, y, z, what }) => [name, x, y, z, what])).toEqual([[1, CELL], [2, OTHER]].map(([id, jail]) => {
      const [at] = spotsIn(jail as PlacedBuilding);
      return [`Man ${id}`, at.x, at.y, at.z, 'your prisoner'];
    }));
    expect(named(1)!.post).toBe(standsAt(CELL).turn + Math.PI);
    stands(60, 300);
    goesOn(0.1);
    expect(seen()).toEqual([]);
    stands(60, 90);
    goesOn(0.1);
    useGameStore.setState({ destination: 'template-03' });
    goesOn(0.1);
    expect(seen()).toEqual([]);
  });

  it('come and go once as the player does, and not on every step of his at one distance', () => {
    has([prisoner(1, 'cell')]);
    const were = [75, 69, 75, 81, 75].map((far) => { stands(CELL.x, CELL.z - far); stepPrisoners(); return named(1); });
    expect(were.map(Boolean)).toEqual([false, true, true, false, false]);
    expect(were[2]).toBe(were[1]);
  });

  it('go with their jail when that is moved, and nobody is free the while', () => {
    has([prisoner(1, 'cell')]);
    goesOn(0.1);
    useGameStore.setState({ buildings: [OTHER], movingBuilding: CELL });
    goesOn(0.1);
    expect([seen().length, game().prisoners.length, notes]).toEqual([0, 1, []]);
    const moved = { ...CELL, x: 70, rot: 1 as const };
    useGameStore.setState({ buildings: [OTHER, moved], movingBuilding: null });
    goesOn(0.1);
    expect([named(1)!.x, named(1)!.z]).toEqual([spotsIn(moved)[0].x, spotsIn(moved)[0].z]);
  });
});

describe('a jail that does not stand any more', () => {
  it('holds nobody: they run for the road, as foes who can be caught again', () => {
    has([prisoner(1, 'cell'), prisoner(2, 'cell'), prisoner(3, 'tower')]);
    goesOn(0.1);
    useGameStore.setState({ buildings: [OTHER] });
    expect(game().prisoners.map(({ id }) => id)).toEqual([3]);
    expect(notes).toEqual(['The jail that held Man 1 and Man 2 does not stand any more. They are free.']);
    const out = useEnemyStore.getState().enemies;
    expect(out.map(({ who, escaped, raid, world, mob }) => [who!.name, escaped!.id, raid, world, mob.fleeing])).toEqual([['Man 1', 1, true, null, true], ['Man 2', 2, true, null, true]]);
    for (const { mob } of out) expect(Math.hypot(mob.x - CELL.x, mob.z - CELL.z)).toBeLessThan(5);
    expect(out[0].mob.x).not.toBe(out[1].mob.x);
    goesOn(0.1);
    expect(seen().map(({ name }) => name)).toEqual(['Man 3']);
  });

  it('gives a band its captain back, wherever the player is, unless another leads it by now', () => {
    const RIVER = 'template-03', row = () => hideoutOf(game().hideouts, RIVER)!, { n } = leaderOf(row()), captain = { n, rank: 2 };
    for (const [deed, leads, isOut] of [[undefined, n], ['won', n + 1], [undefined, n + 1, true]] as const) {
      notes = [];
      const taken = captainFallen(freshHideouts(0), RIVER, 1, true).map((h) => (h.destination === RIVER ? { ...h, captain: { ...h.captain!, deed } } : h));
      useGameStore.setState({ hideouts: taken, destination: 'template-05' });
      has([prisoner(1, 'cell', { kind: 'captain', band: RIVER, captain })]);
      if (isOut) foe(20, 20, 'captain').leads = RIVER;
      useGameStore.setState({ buildings: [] });
      useEnemyStore.getState().clear();
      expect([game().prisoners, leaderOf(row()).n]).toEqual([[], leads]);
      expect(notes).toEqual([expect.stringMatching(leads > n ? /(He|She) is free\.$/ : /(He|She) is free\. (He|She) will lead the outlaws again\.$/)]);
    }
  });

  it('lies in ruins or is gone, whoever did it', () => {
    for (const [falls, isRuin] of [
      [() => game().damageBuilding('cell', 1e6, 'was battered down', true), true], [() => game().wreckPieces(['cell'], []), true], [() => game().removeBuilding('cell'), false],
    ] as const) {
      notes = [];
      has([prisoner(1, 'cell')]);
      falls();
      expect([game().prisoners, notes.filter((n) => n.startsWith('The jail'))]).toEqual([[], ['The jail that held Man 1 does not stand any more. He is free.']]);
      expect(game().buildings.find(({ id }) => id === 'cell')?.ruin ?? false).toBe(isRuin);
    }
  });

  it('is told of by the names of all it held, and which of them will lead a band; two are two', () => {
    const RIVER = 'template-03', { n } = leaderOf(hideoutOf(game().hideouts, RIVER)!);
    useGameStore.setState({ hideouts: captainFallen(freshHideouts(0), RIVER, 1, true) });
    has([prisoner(1, 'cell', { kind: 'captain', band: RIVER, captain: { n, rank: 1 } }), prisoner(2, 'cell')]);
    game().removeBuilding('cell');
    expect(notes).toContain('The jail that held Man 1 and Man 2 does not stand any more. They are free. Man 1 will lead the outlaws again.');
    has([prisoner(1, 'cell'), prisoner(2, 'tower')]);
    game().wreckPieces([], ['cell', 'tower']);
    expect(notes).toContain('The jails that held Man 1 and Man 2 do not stand any more. They are free.');
  });
});
