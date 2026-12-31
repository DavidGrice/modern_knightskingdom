// What the plate beside the map calls the place one is at, and what has a name on the large map.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { pieceOf, type LandKind } from '@/lib/land';
import { capital, inLines, ONE_LINE } from '@/lib/words';
import { plate, slope } from '@/testing/ground';
import { begin, game } from '@/testing/session';
import { ARENA_ENVS, arenaState } from '../arena';
import { CULTIVATED_PLOTS } from '../data/cultivatedPlots';
import { GROUNDS } from '../data/grounds';
import { HIDEOUTS, hideoutSpot } from '../data/hideouts';
import { INTERIORS } from '../data/interiors';
import { TERRAIN_REGIONS } from '../data/terrainRegions';
import { LATER_NAMES, VILLAGER_NAMES } from '../data/villagers';
import { CHALLENGE_DESTINATIONS, OWN_DESTINATIONS, TEMPLATE_ARRIVAL_SPAWN, WORLD_DESTINATION_BY_ID, WORLD_DESTINATIONS } from '../data/worlds';
import { landmarksIn } from '../encounters/ways';
import { goByFloorOf, mountGround, unmountGround } from '../ground';
import { useGameStore } from '../store/gameStore';
import { LISTS, LISTS_WORLD } from '../tilt/grounds';
import type { PlacedBuilding, Villager } from '../types';
import { mapHere } from './atlas';
import { nameHere, nameOfAll, namesIn } from './names';

const AT_HOME = { destination: null, interior: null, buildings: [], villagers: [] };
const at = (x: number, z: number, st: Partial<Parameters<typeof nameHere>[0]> = {}) => nameHere({ ...AT_HOME, ...st }, { x, z });
afterEach(() => { arenaState.env = null; });

describe('the name of a place', () => {
  it('is at home that of the plot of land or the hill one stands on, and else the homestead itself, as far as that goes', () => {
    expect([[0, 0], [30, 62], [150, 35], [48, 90], [0, -94], [-100, -94], [190, 190], [330, -60]].map(([x, z]) => at(x, z)))
      .toEqual(['The Homestead', 'The Home Grove', 'The Old Quarry', 'The Physic Garden', 'The North Downs', 'West Fell', 'The Homestead', 'The Open Country']);
  });

  it('is that of the world one has traveled to, wherever one is in it', () => {
    for (const { id, name } of [...WORLD_DESTINATIONS, ...OWN_DESTINATIONS, ...CHALLENGE_DESTINATIONS]) expect(at(30, 62, { destination: id })).toBe(name);
    expect(at(0, 0, { destination: 'dungeon' })).toBe('The Sealed Crypt');
  });

  it('is that of the ring one fights in, once that is drawn', () => {
    expect(at(0, 0, { destination: 'arena' })).toBe('The Endless Arena');
    arenaState.env = 'lava';
    expect(at(0, 0, { destination: 'arena' })).toBe('The Burning Ring');
  });

  it('is in a room that of its building, or of whoever sleeps there', () => {
    const buildings = [{ id: 'one', type: 'keep' }, { id: 'two', type: 'hut', owner: 'anna' }, { id: 'three', type: 'hut' }] as PlacedBuilding[], villagers = [{ id: 'anna', name: 'Anna', status: 'joined', homeId: 'two' }] as unknown as Villager[];
    const inside = (interior: string) => at(0, 0, { interior, buildings, villagers });
    expect(inside('one')).toMatch(/^The .*Keep$/);
    expect(inside('two')).toBe("Anna's Hut");
    expect(inside('three')).toMatch(/^[A-Z]/);
    expect(inside('gone')).toBe('The Homestead'); // (it was razed while the player was in it)
  });

  it('has room on the plate beside the map, in two lines at the most', () => {
    const all = [
      'The Homestead', ...[...GROUNDS, ...CULTIVATED_PLOTS, ...TERRAIN_REGIONS, ...Object.values(WORLD_DESTINATION_BY_ID), ...ARENA_ENVS].map(({ name }) => name),
      ...Object.values(INTERIORS).map(({ doorLabel }) => doorLabel), ...[...VILLAGER_NAMES, ...LATER_NAMES].map((name) => `${name}'s Hut`),
    ];
    expect(all.length).toBeGreaterThan(40);
    expect(all.flatMap(inLines).filter((line) => line.length > ONE_LINE)).toEqual([]);
  });
});

describe('what has a name on the large map', () => {
  const built = (type: string, x: number, z: number, more: Partial<PlacedBuilding> = {}) => ({ id: `${type} ${x}`, type, x, z, rot: 0, ...more } as unknown as PlacedBuilding);
  const names = (changes = {}) => { useGameStore.setState(changes); return namesIn(game()); };
  const called = (name: string, among = namesIn(game())) => among.find((one) => one.name === name)!;
  /** the land of a world whose ground is a flat plate, and what is there of these kinds within the reach of a name */
  const lay = (world: string) => {
    const { origin: { x, z } } = WORLD_DESTINATION_BY_ID[world];
    useGameStore.setState({ destination: world });
    mountGround(world, new THREE.Group().add(plate(x, 2, z, 30)));
  };
  const under = (name: string, kind: string) => {
    const { x, z, half } = called(name);
    return mapHere(game()).land.built.filter((one) => one.kind === kind && Math.abs(one.x - x) <= half![0] && Math.abs(one.z - z) <= half![1]).length;
  };
  beforeEach(() => begin({ buildings: [], nodes: [] }));
  afterEach(() => unmountGround());

  it('is at home the land and the camp of the merchant, each as far as it goes, and the hills in the midst of them', () => {
    expect(called('The Old Quarry')).toMatchObject({ of: 'land', x: 150, z: 35, half: [14, 16] });
    expect(called('The Physic Garden').half).toEqual([CULTIVATED_PLOTS[0].halfX, CULTIVATED_PLOTS[0].halfZ]);
    expect(called('West Fell')).toMatchObject({ of: 'land', x: -100, z: -94, half: undefined });
    expect(called('The pond')).toMatchObject({ of: 'land', half: [8, 8] });
    expect(names().filter(({ name }) => [...GROUNDS, ...CULTIVATED_PLOTS, ...TERRAIN_REGIONS].some((one) => one.name === name))).toHaveLength(GROUNDS.length + CULTIVATED_PLOTS.length + TERRAIN_REGIONS.length);
  });

  it('are houses that stand, by who lives there: no keep, for that has a pin, no tower, no hut that nobody lives in, and nothing without a door', () => {
    const buildings = [
      built('tavern', 0, 0), built('stable', 20, 0, { rot: 1 }), built('hut', 40, 0, { owner: 'v1' }), built('hut', 50, 0), built('hut', 55, 0, { owner: 'gone' }), built('hut', 60, 0, { owner: 'v1', built: 0.5 }), built('keep', 80, 0), built('tower', 85, 0), built('stonewall', 90, 0),
      built('tavern', 3100, 1000, { world: 'template-08' }),
    ];
    const houses = names({ buildings, villagers: [{ id: 'v1', name: 'Anna', job: 'idle' }] }).filter(({ of, id }) => of === 'house' && buildings.some((b) => b.id === id));
    expect(houses.map(({ name }) => name)).toEqual(['The Tavern', 'The Stable', "Anna's Hut"]);
    const [, stable] = houses, upright = namesIn({ ...game(), buildings: [built('stable', 0, 0)] }).at(-1)!;
    expect([...stable.half!].reverse()).toEqual(upright.half);
    expect(names({ destination: 'template-08' }).filter(({ of }) => of === 'house').map(({ name, x }) => [name, x])).toEqual([['The Tavern', 3100]]);
  });

  it("are the neighbors' huts, until they come to live with the player", () => {
    const huts = (villagers: object[]) => names({ villagers }).filter(({ name }) => /^(Alric|Beda)/.test(name)).map(({ name }) => name);
    expect([huts([]), huts([{ id: 'miller_beda', name: 'Beda', job: 'idle' }])]).toEqual([["Alric's Hut", "Beda's Hut"], ["Alric's Hut"]]);
  });

  it('are the castles of the realm, and its bridge, where they stand', () => {
    for (const [world, castle] of [['template-01', "King Leo's castle"], ['template-05', "Cedric's castle"], ['template-06', 'The Sister Keep']]) {
      lay(world);
      expect([castle, called(castle).of, under(castle, 'keep')]).toEqual([castle, 'castle', 1]);
      // (the Sister Keep's map is turned by a quarter in the realm)
      expect([castle, ...called(castle).half!.map(Math.round)]).toEqual([castle, ...(world === 'template-06' ? [6, 8] : [8, 6])]);
    }
    lay('template-03');
    expect(under('The bridge', 'bridge')).toBe(2);
    const [across, down] = called('The bridge').half!; // (it leads from the east to the west)
    expect(across).toBeGreaterThan(2.5 * down);
    lay('template-05');
    expect(under('The unfinished walls', 'wall')).toBeGreaterThanOrEqual(3);
  });

  it('are the lists, unless the player has built where one would ride', () => {
    const lists = (buildings: PlacedBuilding[]) => names({ destination: LISTS_WORLD, buildings }).some(({ name }) => name === 'The lists');
    expect([lists([]), lists([built('stonewall', LISTS.x, LISTS.z, { world: LISTS_WORLD })])]).toEqual([true, false]);
  });

  it("is an outlaws' camp once it has been found, and not before, also if nobody is left in it", () => {
    for (const site of HIDEOUTS) {
      const camp = (scouted: boolean, strength = 2) => names({ destination: site.destination, hideouts: [{ destination: site.destination, strength, scouted, burntUntil: 0, lastGrowthDay: 0 }] })
        .filter(({ name }) => name.endsWith(' camp'));
      expect([camp(false), camp(false, 0)]).toEqual([[], []]);
      expect(camp(true)).toEqual([expect.objectContaining({ name: `${capital(site.band)}' camp`, ...hideoutSpot(site) })]);
      expect(camp(true, 0)).toHaveLength(1);
    }
  });

  describe('in the places of our own', () => {
    /** what the land is in the middle of what has this name */
    const kindAt = (name: string): LandKind => {
      const { x, z } = called(name);
      return pieceOf(mapHere(game()).land, { minX: x - 3, maxX: x + 3, minZ: z - 3, maxZ: z + 3 }).kindAt(x, z);
    };
    const inside = ({ x, z, half }: ReturnType<typeof called>, { x: ox, z: oz }: { x: number; z: number }, reach: number) => Math.abs(x - ox) + half![0] <= reach && Math.abs(z - oz) + half![1] <= reach;

    it('are the parts of the Gardens', () => {
      lay('queens-gardens');
      expect(['The maze', 'The pool'].map(kindAt)).toEqual(['hedge', 'water']);
      const { origin } = WORLD_DESTINATION_BY_ID['queens-gardens'], laid = names().filter(({ name }) => name !== 'The road out');
      expect(laid.map(({ name }) => name)).toEqual(['The maze', 'The chessboard', 'The fountain', 'The terrace', 'The pool']);
      expect(laid.filter((one) => !inside(one, origin, 67))).toEqual([]); // (nothing past the outer hedge)
    });

    it('are the quarry and what stands in it, or the chambers of the mine, for whoever is down there', () => {
      const { x, z } = WORLD_DESTINATION_BY_ID['jewel-deeps'].origin;
      useGameStore.setState({ destination: 'jewel-deeps' });
      mountGround('jewel-deeps', new THREE.Group().add(plate(x, -4, z, 30)), new THREE.Group().add(slope(x - 10, x + 30, z - 30, z + 30, 10)));
      goByFloorOf(x + 5, 10, z);
      expect([under('The winding tower', 'tower'), under("The foreman's hut", 'house'), under('The sorting table', 'tent')]).toEqual([1, 1, 1]);
      const above = names().map(({ name }) => name);
      goByFloorOf(x + 5, -4, z);
      const below = names().map(({ name }) => name);
      expect(below).toHaveLength(7);
      expect(below.filter((name) => above.includes(name))).toEqual([]);
      expect(below.map(kindAt)).toEqual(below.map(() => 'earth')); // (in the middle of the lake is its island)
    });
  });

  it('has everything that people on the road tell the way to', () => {
    const worlds = [null, ...WORLD_DESTINATIONS.map(({ id }) => id).filter((id) => id in TEMPLATE_ARRIVAL_SPAWN)];
    for (const world of worlds) {
      const known = names({ destination: world }), marks = landmarksIn(world, []).map(({ name, x, z }) => ({ name: capital(name).replace(' of this valley', ''), x, z }));
      const people = marks.filter(({ name }) => !/^The |^West /.test(name));
      expect(marks.filter((one) => !people.includes(one)).filter(({ name, x, z }) => !known.some((it) => it.name === name && it.x === x && it.z === z))).toEqual([]);
    }
  });

  it('has an id of its own, everywhere', () => {
    for (const world of [null, ...Object.keys(WORLD_DESTINATION_BY_ID)]) {
      const ids = names({ destination: world, buildings: [built('hut', 1, 0, { world }), built('hut', 9, 0, { world })] }).map(({ id }) => id);
      expect(new Set(ids).size, String(world)).toBe(ids.length);
    }
  });

  it('is headed by the name of all of the place', () => {
    expect([null, 'template-01', 'dungeon', 'arena'].map(nameOfAll)).toEqual(['The Homestead', "The King's Approach", 'The Sealed Crypt', 'The Endless Arena']);
    arenaState.env = 'snow';
    expect(nameOfAll('arena')).toBe('The Frozen Ring');
  });
});
