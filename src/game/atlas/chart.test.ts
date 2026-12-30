// All that the large map shows: what of it stays the same thing, where the player is on it, who is seen, and what has a name.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { NAMED } from '@/lib/mapMarks';
import { foe } from '@/testing/foes';
import { plate } from '@/testing/ground';
import { begin, game } from '@/testing/session';
import { gameClock } from '../clock';
import { combatState, useEnemyStore } from '../combat';
import { GUILDS } from '../data/guilds';
import { CEDRIC_REVEAL_QUEST, SPAWN } from '../data/world';
import { CHALLENGE_DESTINATIONS, OWN_DESTINATIONS, WORLD_DESTINATION_BY_ID, WORLD_DESTINATIONS } from '../data/worlds';
import { dungeonState } from '../dungeon';
import { worldEnv } from '../env';
import { mountGround, unmountGround } from '../ground';
import { clearMarks, markFoes } from '../markedFoes';
import { playerState } from '../playerState';
import { horses, registerHorse } from '../riding';
import { useGameStore } from '../store/gameStore';
import type { PlacedBuilding } from '../types';
import { chartHere } from './chart';

const DAY = 0.45, chart = (was?: ReturnType<typeof chartHere>) => chartHere(game(), was);
const house = (type: string, x: number, z: number, more: Partial<PlacedBuilding> = {}) => ({ id: `${type} ${x}`, type, x, z, rot: 0, hp: 9, maxHp: 9, ...more } as unknown as PlacedBuilding);
const foes = () => chart().marks.filter(({ as }) => as === 'foe').map(({ x }) => x);
const forget = () => {
  useEnemyStore.getState().clear();
  clearMarks();
  unmountGround();
  for (const id of Object.keys(horses)) delete horses[id];
  dungeonState.layout = null;
  worldEnv.time = DAY;
  Object.assign(playerState, { x: SPAWN[0], z: SPAWN[2], yaw: 0, pendingTeleport: null });
  combatState.teleportTo = null;
};
beforeEach(() => { forget(); begin({ nodes: [], buildings: [] }); worldEnv.time = DAY; });
afterEach(forget);

describe('the player on it', () => {
  it('are where they are, and look the way they look, as a clock goes from the north', () => {
    Object.assign(playerState, { x: 12, z: -7, yaw: Math.PI / 2 }); // (to the west)
    expect(chart().you).toEqual({ x: 12, z: -7, looks: -Math.PI / 2 });
  });

  it('are at their house while they are in it, and the map is that of the land it stands on', () => {
    const hut = house('hut', 40, -20);
    useGameStore.setState({ buildings: [hut] });
    const outside = chart();
    useGameStore.setState({ interior: hut.id });
    Object.assign(playerState, { x: 105, z: 140, yaw: 2 }); // (where its room is)
    const inside = chart(outside);
    expect(inside.you).toEqual({ x: 40, z: -20, looks: 0 });
    expect([inside.land === outside.land, inside.marks === outside.marks, inside.names === outside.names]).toEqual([true, true, true]);
    useGameStore.setState({ interior: 'a hut that is gone' });
    expect(chart().you).toEqual({ x: 105, z: 140, looks: -2 });
    expect(chart().marks.length).toBeGreaterThan(0);
  });
});

describe('what it shows', () => {
  it('stays the very same thing for as long as it says the same, each part by itself', () => {
    const first = chart(), again = chart(first);
    expect((['land', 'whole', 'marks', 'names', 'you'] as const).filter((part) => again[part] !== first[part])).toEqual([]);
    playerState.x += 1;
    foe(3, 3);
    const later = chart(first);
    expect((['land', 'whole', 'marks', 'names', 'you'] as const).filter((part) => later[part] !== first[part])).toEqual(['marks', 'you']);
    useGameStore.setState({ buildings: [house('tavern', 40, -20)] });
    expect((['land', 'whole', 'marks', 'names', 'you'] as const).filter((part) => chart(later)[part] !== later[part])).toEqual(['land', 'names']);
  });

  it('stays all of it as it was while the player is on their way to another place, for they are at neither of the two then', () => {
    const home = chart();
    useGameStore.setState({ destination: 'template-02' });
    playerState.pendingTeleport = { x: 1300, z: 1000 };
    expect(chart(home)).toBe(home);
    expect(chart().land).not.toBe(home.land); // (whoever has no map yet gets one)
    playerState.pendingTeleport = null;
    combatState.teleportTo = [1300, 1000];
    expect(chart(home)).toBe(home);
    combatState.teleportTo = null;
    Object.assign(playerState, { x: 1300, z: 1000 });
    expect(chart(home)).not.toBe(home);
    expect(chart(home).you).toMatchObject({ x: 1300, z: 1000 });
  });

  it('has the foes who are about, as far off as one sees on the round map at the most, and whoever is marked wherever he is', () => {
    playerState.x = 0; playerState.z = 0;
    foe(150, 0);
    foe(-199, 0);
    const { id } = foe(230, 0);
    expect(foes()).toEqual([150, -199]);
    markFoes([{ id, far: 0 }], id);
    gameClock.advance(1);
    expect(foes()).toEqual([150, -199, 230]);
  });

  it('has everybody in the ring, from whichever end of it the player looks', () => {
    useGameStore.setState({ destination: 'arena' });
    Object.assign(playerState, { x: -4200 - 38, z: 4200 });
    foe(-4200 + 38, 4200, 'bandit', 'arena');
    expect(foes()).toEqual([-4162]);
  });
});

describe('the names on it', () => {
  it('are those of the land and the houses, and of whoever and whatever has a pin, what matters most first', () => {
    useGameStore.setState({ buildings: [house('keep', 40, -30), house('tavern', 20, -20)] });
    const { names } = chart(), of = names.map((one) => NAMED.indexOf(one.of));
    expect(of).toEqual([...of].sort());
    expect(new Set(names.map((one) => one.of))).toEqual(new Set(NAMED));
    expect(names[0]).toEqual({ id: 'Your keep 1', name: 'Your keep', of: 'castle', x: 40, z: -30, half: [8, 8] }); // (as far as its foundation reaches)
    for (const name of ['The signpost', "The merchant's camp", 'Alric', 'Beda', 'The Old Quarry', 'West Fell', 'The pond', 'The Tavern', "Alric's Hut"]) expect(names.map((one) => one.name)).toContain(name);
  });

  it('each have an id of their own, also those of two horses that are both out', () => {
    for (const id of ['one', 'two']) registerHorse(id, 'x', id === 'one' ? 5 : 9, 3).out = true;
    const { names } = chart(), ids = names.map(({ id }) => id);
    expect(names.filter(({ name }) => name === 'Your horse').map(({ id, x }) => [id, x])).toEqual([['Your horse 1', 5], ['Your horse 2', 9]]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  const everywhere = [null, ...[...WORLD_DESTINATIONS, ...OWN_DESTINATIONS, ...CHALLENGE_DESTINATIONS].map(({ id }) => id), 'dungeon'];
  it.each(everywhere)('leave no pin without one: %s', (destination) => {
    dungeonState.layout = { rooms: [], corridors: [], walls: [], wallStyle: 'mc005', entryPos: { x: 4200, z: 4210 } } as never;
    useGameStore.setState({
      destination, completedQuests: ['first_steps', 'cozy_beginnings', 'word_from_river', CEDRIC_REVEAL_QUEST, 'royal_summons'], buildings: [house('keep', 40, -30)],
      claimedWorlds: destination ? { [destination]: { x: WORLD_DESTINATION_BY_ID[destination].origin.x, z: WORLD_DESTINATION_BY_ID[destination].origin.z, groundY: 0 } } : {},
      hideouts: destination ? [{ destination, strength: 3, scouted: true, burntUntil: 0, lastGrowthDay: 0 }] : [],
    });
    const { marks, names } = chart(), pins = marks.filter(({ as }) => typeof as === 'object' && 'pin' in as);
    expect(pins.length).toBeGreaterThan(0);
    expect(pins.filter(({ x, z }) => !names.some((one) => Math.hypot(one.x - x, one.z - z) < 2))).toEqual([]);
    expect(names.filter(({ name }) => !/^[A-Z][A-Za-z' ]+$/.test(name) || name.length > 26)).toEqual([]);
  });

  it('are those of the guilds at their halls, and of a settlement that has been founded on claimed land', () => {
    for (const { world, name, hall } of GUILDS) {
      useGameStore.setState({ destination: world, claimedWorlds: {}, settlements: {} });
      expect(chart().names).toContainEqual({ id: `${name} 1`, name, of: 'place', x: hall.x, z: hall.z, half: [0, 0] });
    }
    const mine = () => chart().names.filter(({ name }) => name.startsWith('Your')).map(({ name }) => name);
    useGameStore.setState({ destination: 'template-08', claimedWorlds: { 'template-08': { x: 3100, z: 1000, groundY: 0 } } });
    const before = mine();
    useGameStore.setState({ settlements: { 'template-08': { since: 1, lastCollectedAt: 1 } } as never });
    expect([before, mine()]).toEqual([['Your land'], ['Your settlement']]);
  });
});

it('goes as far as the land does, once that is laid', () => {
  const { origin: { x, z } } = WORLD_DESTINATION_BY_ID['template-02'];
  useGameStore.setState({ destination: 'template-02' });
  const before = chart();
  expect(before.whole).toEqual({ minX: x - 100, maxX: x + 100, minZ: z - 100, maxZ: z + 100 });
  mountGround('template-02', new THREE.Group().add(plate(x, 2, z, 30)));
  const { whole } = chart(before);
  expect([whole.maxX - whole.minX, whole.maxZ - whole.minZ].map((long) => Math.round(long / 10))).toEqual([6, 6]);
});
