// What stands about in each world, and that it is right about the people who live there.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ownToWorld, worldToOwn, wrapAngle } from '@/lib/math';
import { CEDRICS_BARS, CEDRICS_CAMP, MADE, MODELS, type ThingName } from './data/dressing';
import { CEDRICS_ENGINES } from './data/cedricsEngines';
import { BURNT_STORES, BURNT_TENT } from './data/campBuilds';
import { buildShape } from './data/shapes';
import { GUILDS } from './data/guilds';
import { CAMP_ARMOURY, CAMP_FIRE, CAMP_PARTS, HIDEOUTS, HIDEOUT_AT, type HideoutSite } from './data/hideouts';
import { NPC_BY_ID, NPCS } from './data/npcs';
import { TERRAIN_REGIONS } from './data/terrainRegions';
import { BATTLE_DOME, CEDRIC_CAMP, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD, NPC_KING, STORM_WORLD } from './data/world';
import { placeAt, placesIn, TEMPLATE_ARRIVAL_SPAWN, turnOf, WORLD_DESTINATIONS } from './data/worlds';
import { inFrontOf, yawTo } from './facing';
import { BURN_SECONDS, campBurn, resetCampBurn } from './hideoutCamp';
import { COUNTRYSIDE, sceneryIn } from './scenery';
import { siegeState } from './siegeCamp';
import { ASIDE, HALF, onCourse, PASS, REACH } from './tilt/course';
import { LISTS, LISTS_WORLD } from './tilt/grounds';
import { roomFor, within } from './solidGeometry';
import { solidsIn } from './solids';
import { useGameStore } from './store/gameStore';
import { campPoint, strongholdSite } from './strongholds';
import { campPlaces, campSpot } from './strongholdSiege';
import type { Hideout } from './types';

/** all there is in a world, each where its foot is, and how far its model is turned (at 0 its front is to the south) */
const things = (world: string | null) => sceneryIn(world).flatMap(({ x, z, y = 0, yaw: turn = 0, of }) => of.map((thing) => ({
  ...thing, ...ownToWorld({ x, z, turn }, thing.x, thing.z), y: y + (thing.y ?? 0), turn: turn + (thing.yaw ?? 0),
})));
type Thing = ReturnType<typeof things>[number];
const all = (world: string, what: ThingName): Thing[] => things(world).filter((thing) => thing.what === what);
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const NOTHING = { completedQuests: [], defeatedCedric: false, hideouts: [], dayCount: 5, claimedWorlds: {} };
beforeEach(() => useGameStore.setState(NOTHING));
afterEach(() => {
  useGameStore.setState(NOTHING);
  resetCampBurn();
  siegeState.on = null;
});

describe("the King's court", () => {
  const COURT = 'template-01', { queen, john } = NPC_BY_ID;

  it('has the throne behind him, on a dais that leaves him and the Queen the ground before it', () => {
    const [dais] = all(COURT, 'dais'), [throne] = all(COURT, 'throne'), edge = dais.z - MADE.dais[2] / 2;
    // they look north, so what is behind them is to the south
    expect(edge).toBeGreaterThan(Math.max(NPC_KING.z, queen.z) + 0.5);
    expect(edge).toBeLessThan(NPC_KING.z + 3);
    expect([throne.x, throne.y]).toEqual([NPC_KING.x, MADE.dais[1]]);
    expect(Math.abs(throne.z - dais.z) + MODELS.throne.size[2] / 2).toBeLessThan(MADE.dais[2] / 2);
    // whoever sits in it looks where the King looks
    expect(Math.cos(throne.turn)).toBeCloseTo(-1, 9);
    for (const what of ['crest', 'torch'] as const) {
      const [one, other] = all(COURT, what);
      expect((one.x + other.x) / 2, what).toBeCloseTo(NPC_KING.x, 9);
      expect(one.z, what).toBe(other.z);
    }
    expect(all(COURT, 'crest').map((c) => !!c.mirrored)).toEqual([false, true]);
  });

  it('has John’s stores round him, and nothing where one stands to talk to him', () => {
    const stores = things(COURT).filter((t) => apart(t, john) < 8 && t.what !== 'torch'), talking = inFrontOf(john);
    expect(stores.map(({ what }) => what).sort()).toEqual(['barrel', 'barrel', 'chest', 'crate']);
    for (const s of stores) {
      expect(apart(s, john)).toBeGreaterThan(2);
      expect(apart(s, talking)).toBeGreaterThan(1.5);
    }
  });
});

describe('the Tourney Grounds', () => {
  it('have a pennant at either end of the tilt, the blue one on Richard’s side', () => {
    const [red, blue] = ['#b03a2e', '#2e5fb0'].map((dyed) => all('template-02', 'flag').find(({ colour }) => colour === dyed)!), { richard } = NPC_BY_ID;
    // (a flag's pole is 0.54 m west of the middle of its model)
    for (const [flag, place] of [[red, 'redPennant'], [blue, 'bluePennant']] as const) {
      const pole = all('template-02', 'flagpole').find((t) => apart(t, placeAt('template-02', place)) === 0)!;
      expect([flag.x, flag.y, flag.z], place).toEqual([expect.closeTo(pole.x + 0.54, 9), expect.closeTo(pole.y + MADE.flagpole[1], 9), pole.z]);
    }
    expect(Math.abs(blue.z - richard.z)).toBeLessThan(Math.abs(red.z - richard.z));
  });

  /** what stands by the lists: the rail and its two pennants */
  const lists = () => things(LISTS_WORLD).filter((t) => Math.abs(t.x - LISTS.x) < 2 && Math.abs(t.z - LISTS.z) < HALF);

  it('have a rail along which one jousts, in one piece, with the horses\' way free on both sides of it and round its ends', () => {
    const rails = lists().filter((t) => t.what === 'rail').sort((a, b) => a.z - b.z), [long, , deep] = MODELS.rail.size;
    expect(rails.length).toBeGreaterThan(3);
    for (const [i, rail] of rails.entries()) {
      expect([rail.x, Math.abs(Math.sin(rail.turn))]).toEqual([LISTS.x, expect.closeTo(1, 9)]);
      if (i) expect(rail.z - rails[i - 1].z).toBeCloseTo(long, 6);
    }
    const ends = [rails[0].z - long / 2, rails.at(-1)!.z + long / 2];
    expect((ends[0] + ends[1]) / 2).toBeCloseTo(LISTS.z, 6);
    // (it is between the two all the while they are as near to each other as a lance is long, and does not reach the ends of the course)
    expect([ends[1] - LISTS.z > REACH, ends[1] - LISTS.z < HALF - 1]).toEqual([true, true]);
    expect(deep / 2).toBeLessThan(ASIDE - 0.5);
    expect(lists().filter((t) => t.what === 'flag').map((t) => [t.colour, t.z < LISTS.z])).toEqual([['#b03a2e', true], ['#2e5fb0', false]]);
    for (const end of ['north', 'south'] as const) for (let far = 0; far < PASS; far += 0.25) {
      const at = onCourse(end, far), rider = { x: LISTS.x + at.x, z: LISTS.z + at.z };
      for (const pole of all(LISTS_WORLD, 'flagpole')) expect(apart(pole, rider), `${end}, ${far} m on`).toBeGreaterThan(0.6);
    }
  });

  it('have no rail where the player has built on the horses\' way', () => {
    const there = lists().length, built = (dx: number, dz: number) => {
      useGameStore.setState({ buildings: [{ id: 'b', type: 'mc001', x: LISTS.x + dx, z: LISTS.z + dz, rot: 0, world: LISTS_WORLD }] });
      return lists().length;
    };
    expect([built(0, 3), built(0, 40), built(12, 0), built(2, -16)]).toEqual([0, there, there, 0]);
    useGameStore.setState({ buildings: [] });
  });
});

describe("a guild's hall", () => {
  it('is in the world the guild lives in, open to the side it looks to, its wares at the back of its floor', () => {
    for (const { name, world, hall, colour } of GUILDS) {
      const here = things(world).filter((t) => apart(t, hall) < 4);
      /** how far something is before the middle of the hall, the way it looks, and how far to its left */
      const from = ({ x, z }: Thing) => {
        const dx = x - hall.x, dz = z - hall.z;
        return { ahead: -dx * Math.sin(hall.yaw) - dz * Math.cos(hall.yaw), left: -dx * Math.cos(hall.yaw) + dz * Math.sin(hall.yaw) };
      };
      const flown = here.filter((t) => t.what === 'flag'), poles = here.filter((t) => t.what === 'flagpole'), wares = here.filter((t) => t.what === 'crate' || t.what === 'barrel');
      expect(here.some((t) => t.what === 'plinth' && apart(t, hall) < 1e-9), name).toBe(true);
      expect(poles.map((t) => [Math.sign(Math.round(from(t).left)), from(t).ahead > 1.5]).sort(), name).toEqual([[-1, true], [1, true]]);
      expect(flown.map((t) => [t.colour, t.y]), name).toEqual(poles.map((t) => [colour, t.y + MADE.flagpole[1]]));
      expect(wares, name).toHaveLength(2);
      expect(wares.every((t) => from(t).ahead < 0 && t.y === MADE.plinth[1]), name).toBe(true);
    }
  });
});

describe("Princess Storm's Battle Dome", () => {
  const { storm } = NPC_BY_ID;
  /** a spot of it as the original's map lies, from its middle: the map of that world is turned in the realm */
  const RING = { ...BATTLE_DOME, turn: turnOf(STORM_WORLD) }, own = (at: { x: number; z: number }) => worldToOwn(RING, at.x, at.z);
  /** which way something is from the middle there: 0 north, growing to the east */
  const bearing = (at: { x: number; z: number }) => Math.atan2(own(at).u, -own(at).v);

  it('is a ring of walls that turn their faces to its middle, with one way in, on the north', () => {
    const ring = all(STORM_WORLD, 'ringWall').sort((a, b) => bearing(a) - bearing(b));
    expect(ring.length).toBeGreaterThan(12);
    for (const wall of ring) {
      const face = [Math.sin(wall.turn - RING.turn), Math.cos(wall.turn - RING.turn)], at = bearing(wall);
      expect(Math.abs(face[0] * Math.sin(at) - face[1] * Math.cos(at))).toBeCloseTo(1, 9);
      expect(BATTLE_DOME.radius - apart(wall, BATTLE_DOME)).toBeCloseTo(0, 0);
    }
    const open = ring.map((wall, i) => {
      const wide = (bearing(ring[(i + 1) % ring.length]) - bearing(wall) + 2 * Math.PI) % (2 * Math.PI);
      return { wide: wide * BATTLE_DOME.radius, middle: wrapAngle(bearing(wall) + wide / 2) };
    }).filter(({ wide }) => wide > 4);
    expect(open).toEqual([{ wide: expect.any(Number), middle: expect.closeTo(0, 9) }]);
    // each reaches from one pillar to the next, and nobody gets through anywhere but on the north
    const pillars = [...all(STORM_WORLD, 'ringPillar'), ...all(STORM_WORLD, 'post')], solids = solidsIn(STORM_WORLD);
    expect(pillars).toHaveLength(ring.length + 1);
    for (const wall of ring) {
      const ends = pillars.map((p) => apart(p, wall)).sort((a, b) => a - b).slice(0, 2);
      for (const end of ends) expect(end).toBeCloseTo((MADE.ringWall[0] + MADE.ringPillar[0]) / 2, 9);
    }
    for (let angle = 0.42; angle < 2 * Math.PI - 0.42; angle += 0.01) {
      const { x, z } = ownToWorld(RING, Math.sin(angle) * BATTLE_DOME.radius, -Math.cos(angle) * BATTLE_DOME.radius);
      expect(roomFor(solids, [], x, z, { r: 0.05, low: 0.6, high: 1.6 }), `${angle}`).toBe(false);
    }
  });

  it('has her inside, across from the way in, which she looks at', () => {
    expect(storm.world).toBe(STORM_WORLD);
    expect(own(storm)).toEqual({ u: expect.closeTo(0, 9), v: expect.any(Number) });
    expect(own(storm).v).toBeGreaterThan(0);
    expect(wrapAngle(storm.yaw - yawTo(storm, ownToWorld(RING, 0, -BATTLE_DOME.radius)))).toBeCloseTo(0, 9);
    for (const p of [storm, inFrontOf(storm)]) expect(apart(p, BATTLE_DOME)).toBeLessThan(BATTLE_DOME.radius - 1);
  });

  it('has the ring free from the way in to the other side of it, four metres wide, and a flag on each of its posts', () => {
    const across = ownToWorld(RING, 0, BATTLE_DOME.radius), inTheWay = solidsIn(STORM_WORLD).filter((s) => !within([s], across.x, across.z, 1.2).length);
    for (let z = -BATTLE_DOME.radius; z < BATTLE_DOME.radius - 1; z += 0.5) {
      for (let x = -2; x <= 2; x += 0.5) {
        const at = ownToWorld(RING, x, z);
        expect(roomFor(inTheWay, [], at.x, at.z, { r: 0.2, low: 0.05, high: 2 }), `${x}, ${z}`).toBe(true);
      }
    }
    const posts = all(STORM_WORLD, 'post'), flags = all(STORM_WORLD, 'flag');
    expect(posts).toHaveLength(5);
    // (a flag's pole is 0.54 m west of the middle of its model)
    expect(flags.map((flag) => [own(flag).u - 0.54, flag.y, own(flag).v])).toEqual(posts.map((post) => [expect.closeTo(own(post).u, 9), MADE.post[1], expect.closeTo(own(post).v, 9)]));
  });
});

describe("Cedric's camp", () => {
  it('is not there before one has earned one’s arms, and has bars before him once he is beaten', () => {
    // (his castle is there whatever happens, behind it)
    const inCamp = () => things(CEDRIC_WORLD).filter((t) => apart(t, CEDRIC_CAMP) < 30).map(({ what }) => what).sort();
    const engines = CEDRICS_ENGINES.flatMap(({ of }) => of), before = inCamp().map((what) => ({ what }));
    expect(before.filter(({ what }) => what === 'siegeTower' || what === 'ram')).toEqual([]);
    useGameStore.setState({ completedQuests: [CEDRIC_REVEAL_QUEST] });
    expect(inCamp()).toEqual([...before, ...CEDRICS_CAMP, ...engines].map(({ what }) => what).sort());
    useGameStore.setState({ defeatedCedric: true });
    expect(inCamp()).toEqual([...before, ...CEDRICS_CAMP, ...engines, ...CEDRICS_BARS].map(({ what }) => what).sort());
    // he looks north from (0, 2.5) of his camp
    for (const bar of all(CEDRIC_WORLD, 'lattice')) expect(bar.z).toBeLessThan(CEDRIC_CAMP.z + 2.5);
  });
});

describe("an outlaw band's camp", () => {
  /** what is left of its three tents and of its two piles of stores */
  const ASHES = ['burntTent', 'burntTent', 'burntTent', 'burntStores', 'burntStores'];
  const band = (site: HideoutSite, over: Partial<Hideout> = {}) => useGameStore.setState({
    hideouts: [{ destination: site.destination, strength: 1, scouted: true, burntUntil: 0, lastGrowthDay: 0, ...over }],
  });
  /** what there is of it (and not of the guild's hall that is in the same world) */
  const inCamp = (site: HideoutSite) => things(site.destination).filter((t) => apart(t, campPoint(site, [0, 0])) < 12);
  const SPOTS = [...CAMP_PARTS, { at: [CAMP_ARMOURY[0].x, CAMP_ARMOURY[0].z] as const, of: CAMP_ARMOURY }];

  it('has its tents, its stores and its weapons on its ground, each where one sets it alight, the tents open to the fire', () => {
    for (const site of HIDEOUTS) {
      band(site);
      const left = inCamp(site), fire = campPoint(site, CAMP_FIRE);
      expect(left).toHaveLength(SPOTS.flatMap(({ of }) => of).length);
      for (const tent of left.filter(({ what }) => what === 'tent')) {
        expect(wrapAngle(tent.turn - Math.atan2(fire.x - tent.x, fire.z - tent.z)), site.band).toBeCloseTo(0, 9);
      }
      for (const { at, of } of SPOTS) {
        for (const { what } of of) {
          const near = left.findIndex((t) => t.what === what && apart(t, campPoint(site, at)) < 1.3);
          expect(near, `${what} of ${site.band}`).toBeGreaterThan(-1);
          expect(left[near].y).toBe(site.groundY);
          left.splice(near, 1);
        }
      }
      // the way in to it is on the side a traveller comes from
      const arrival = TEMPLATE_ARRIVAL_SPAWN[site.destination], [front, back] = ([[0, 15], [0, -15]] as const).map((p) => campPoint(site, p));
      expect(apart(front, arrival)).toBeLessThan(apart(back, arrival));
    }
  });

  it('has the canvas black with smoke while it burns, and after that what is left there; and loses its weapons with the last of it', () => {
    const [site] = HIDEOUTS, tents = () => inCamp(site).filter(({ what }) => what === 'tent');
    band(site);
    const before = inCamp(site), [west] = tents();
    campBurn.site = site.destination;
    campBurn.parts = { tent_w: BURN_SECONDS, barrels: BURN_SECONDS };
    expect(inCamp(site).map(({ colour: _, ...rest }) => rest)).toEqual(before.map(({ colour: _, ...rest }) => rest));
    expect(tents().map(({ colour }, i) => colour === CAMP_PARTS[i].of[0].colour)).toEqual([false, true, true]);
    campBurn.parts = { tent_w: 0, barrels: 0 };
    const now = inCamp(site), burnt = now.filter(({ what }) => ASHES.includes(what));
    expect(now.filter((t) => !burnt.includes(t))).toEqual(before.filter((t) => t.what !== 'barrel' && apart(t, west) > 0));
    // (the tent's lies as that stood)
    expect(burnt.map(({ what, x, z, turn }) => ({ what, x, z, turn }))).toEqual([
      { what: 'burntTent', x: west.x, z: west.z, turn: west.turn }, { what: 'burntStores', ...campPoint(site, CAMP_PARTS[4].at), turn: expect.any(Number) },
    ]);
    // and it is as solid as its bricks
    const shapes = solidsIn(site.destination).filter((s) => burnt.some((t) => apart(s, t) < 1e-9)).map(({ shape }) => shape);
    expect(shapes).toEqual([BURNT_TENT, BURNT_STORES].map((build) => buildShape(build)));
    campBurn.parts = Object.fromEntries(CAMP_PARTS.map(({ id }) => [id, 0]));
    expect(inCamp(site).map(({ what }) => what)).toEqual(ASHES);
  });

  it('is gone when the band is, or lies in its ashes', () => {
    const [site] = HIDEOUTS;
    for (const [gone, left] of [[{ strength: 0 }, []], [{ strength: 0, burntUntil: 9 }, ASHES]] as const) {
      band(site, gone);
      expect(inCamp(site).map(({ what }) => what)).toEqual(left);
    }
  });
});

describe('the camp of a siege', () => {
  it('has its banner where it is struck, and its tent where crews are hired, looking at the camp', () => {
    const site = HIDEOUT_AT['template-06'], walls = strongholdSite(site, 4);
    const camp = campSpot(walls, () => site.groundY, () => true)!, places = campPlaces(walls, camp), before = things(site.destination);
    siegeState.on = { destination: site.destination, stage: 'camp', camp, ...places, crews: [], sally: { spawnTimer: 40 } };
    const [banner, dyed, tent, flag, shot, ...more] = things(site.destination).filter((t) => !before.some((b) => apart(b, t) < 1e-9 && b.what === t.what));
    expect([banner.what, dyed.what, tent.what, flag.what, shot.what, more.map(({ what }) => what)]).toEqual(['flagpole', 'flag', 'roundTent', 'flag', 'shot', ['campfire']]);
    // its fire is out of the way of whoever is at the marker, or at the banner
    for (const at of [camp, places.banner, places.tent]) expect(apart(more[0], at)).toBeGreaterThan(MADE.campfire[0] / 2 + 1.5);
    expect(flag.y).toBeCloseTo(tent.y + MADE.roundTent[1], 9);
    expect([apart(banner, places.banner), apart(tent, places.tent)]).toEqual([expect.closeTo(0, 9), expect.closeTo(0, 9)]);
    // the tent is open to its front (+z), where the marker is, and behind that the gate
    const look = Math.sin(tent.turn) * (camp.x - tent.x) + Math.cos(tent.turn) * (camp.z - tent.z);
    expect(look).toBeGreaterThan(2);
    expect(apart(tent, campPoint(site, [0, 0]))).toBeGreaterThan(apart(camp, campPoint(site, [0, 0])));
    siegeState.on = null;
    expect(things(site.destination)).toEqual(before);
  });
});

describe('a plot that is claimed', () => {
  it('has the player’s flag beside its middle, out of the way of whoever stands or is talked to there', () => {
    for (const { id: world, origin } of [...WORLD_DESTINATIONS]) {
      const founders = NPCS.filter((npc) => npc.world === world), plot = { ...(placesIn(world).plot ?? origin), groundY: 0 }, before = things(world);
      useGameStore.setState({ claimedWorlds: { [world]: { x: plot.x, z: plot.z, groundY: 0 } } });
      const [flag, ...more] = things(world).filter((t) => !before.some((b) => apart(b, t) < 1e-9 && b.what === t.what)), pole = { x: flag.x - 0.54, z: flag.z };
      expect([flag.what, flag.y, more], world).toEqual(['flag', 0, []]);
      expect(apart(pole, plot), world).toBeCloseTo(3, 9);
      for (const at of founders.flatMap((npc) => [npc, inFrontOf(npc)])) expect(apart(pole, at), world).toBeGreaterThan(1.5);
      expect(sceneryIn(world)).toBe(sceneryIn(world));
      useGameStore.setState(NOTHING);
      expect(things(world)).toEqual(before);
    }
  });
  it('has a torch beside the flag once people live there', () => {
    const plot = placesIn('template-08').plot!, lit = () => all('template-08', 'torch').filter((t) => apart(t, plot) < 6).length;
    useGameStore.setState({ claimedWorlds: { 'template-08': { x: plot.x, z: plot.z, groundY: 0 } } });
    const before = lit();
    useGameStore.setState({ settlements: { 'template-08': { since: 0, lastCollectedAt: 0 } } } as never);
    expect(lit()).toBe(before + 1);
    useGameStore.setState({ settlements: {} });
  });
  it('has the flag of its own world, whatever else is claimed', () => {
    const plots = { 'template-01': { x: 1010, z: 1020, groundY: 0 }, 'template-02': { x: 1310, z: 990, groundY: 0 } };
    const flags = (world: string) => things(world).filter(({ what }) => what === 'flag').map(({ x, z }) => [x, z]);
    const before = ['template-01', 'template-02', 'template-03'].map(flags);
    useGameStore.setState({ claimedWorlds: plots });
    expect(['template-01', 'template-02', 'template-03'].map(flags)).toEqual([
      [...before[0], [1010 + 1.8 + 0.54, 1020 + 2.4]], expect.arrayContaining([...before[1], [1310 + 1.8 + 0.54, 990 + 2.4]]), before[2],
    ]);
    expect(flags('template-02')).toHaveLength(before[1].length + 1);
  });
});

describe('whoever is at their post all night', () => {
  const POSTED = ['john', 'richard', 'wyeth', 'garrick', 'torvald', 'fenwick', 'king', 'queen', 'storm'] as const;
  it('has a fire near, that nobody has to walk round to talk to them', () => {
    for (const id of POSTED) {
      const npc = NPC_BY_ID[id], fires = things(npc.world!).filter(({ what }) => what === 'torch' || what === 'campfire');
      expect(Math.min(...fires.map((fire) => apart(fire, npc))), id).toBeLessThan(6);
      for (const at of [npc, inFrontOf(npc)]) expect(Math.min(...fires.map((fire) => apart(fire, at))), id).toBeGreaterThan(1.2);
    }
  });

  it('has none where the player has built', () => {
    const { garrick } = NPC_BY_ID, near = () => things('template-04').filter((t) => t.what === 'torch' && apart(t, garrick) < 3);
    const [torch, ...more] = near();
    expect(more).toEqual([]);
    useGameStore.setState({ buildings: [{ id: 'b', type: 'wall', x: torch.x, z: torch.z, rot: 0, world: 'template-04' }] } as never);
    expect(near()).toEqual([]);
    useGameStore.setState({ buildings: [] });
  });
});

describe('the gate of a stronghold', () => {
  it('has a torch on either side of it, as long as there is somebody to light them', () => {
    const [site] = HIDEOUTS, torches = (strength: number, over: Partial<Hideout> = {}) => {
      useGameStore.setState({ hideouts: [{ destination: site.destination, strength, scouted: true, burntUntil: 0, lastGrowthDay: 0, ...over }] });
      return all(site.destination, 'torch').filter((t) => apart(t, campPoint(site, [0, 16])) < 7).map((t) => [Math.round(apart(t, campPoint(site, [0, 0]))), t.y]);
    };
    expect([torches(2), torches(3), torches(5), torches(0, { burntUntil: 9 })]).toEqual([[], [[18, site.groundY], [18, site.groundY]], [[18, site.groundY], [18, site.groundY]], []]);
  });
});

describe('the scenery of a world', () => {
  it('is the same list as long as nothing of it is another', () => {
    useGameStore.setState({ completedQuests: [CEDRIC_REVEAL_QUEST] });
    const lists = () => [null, ...WORLD_DESTINATIONS.map(({ id }) => id)].map(sceneryIn), before = lists();
    useGameStore.setState({ completedQuests: [CEDRIC_REVEAL_QUEST, 'another'], hideouts: [], dayCount: 6 });
    lists().forEach((list, i) => expect(list).toBe(before[i]));
    // (at home all but these is the player's own)
    expect(before[0].filter((it) => !COUNTRYSIDE.includes(it)).flatMap(({ of }) => of.map(({ what }) => what))).toEqual(['signpost', 'dock', 'spring', ...TERRAIN_REGIONS.map(() => 'cairn')]);
  });
});
