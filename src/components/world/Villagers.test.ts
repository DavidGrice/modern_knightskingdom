import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AiRuntime from '@/ai/AiRuntime';
import { agentManager } from '@/ai/core/AgentManager';
import { useEnemyStore } from '@/game/combat';
import { pocketFor } from '@/game/data/interiors';
import { NPC_BY_ID } from '@/game/data/npcs';
import { SETTLEMENTS } from '@/game/data/settlements';
import { villagerHomeSpot } from '@/game/data/villagers';
import { inTalk, useRoad } from '@/game/encounters/folk';
import { closeTalk } from '@/game/encounters/talk';
import { worldEnv } from '@/game/env';
import { callFeast } from '@/game/feast/feast';
import { feastNow } from '@/game/feast/now';
import { mountGround, unmountGround } from '@/game/ground';
import { rebuildNav } from '@/game/navgrid';
import { playerState } from '@/game/playerState';
import { roomFor } from '@/game/solidGeometry';
import { solidsIn } from '@/game/solids';
import { useGameStore } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import type { CharacterConfig, PlacedBuilding, Villager } from '@/game/types';
import { talkTo } from '@/game/villageTalk';
import { aboutNow } from '@/game/workSignal';
import { seatsIn, type Seat } from '@/game/seats';
import { villagerAt, villagerMobs } from '@/game/villagerMobs';
import { audio } from '@/lib/audio';
import { figureTurn } from '@/game/facing';
import { wrapAngle } from '@/lib/math';
import { mulberry32 } from '@/lib/rng';
import { ON_A_SEAT, UNDER_THE_SEAT } from '@/lib/rig/stances';
import { plate } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import Roads from '../encounters/Roads';
import Villagers from './Villagers';

vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('../character/LoadoutGear', () => ({ default: () => null }));

// The villagers as the player sees them: Villagers.tsx's figures with the AI at work (AiRuntime), measured where the
// scene has them.

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const WAT: Villager = { id: 'home1', name: 'Wat', job: 'idle' };
const GROUND_Y = 2;
const NOON = 0.5;
const game = () => useGameStore.getState();
type Spot = { x: number; z: number };
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

let world: Mounted | null = null;

/** a game loaded at the homestead, with a settlement at the feet of whoever sold the deed, or at `where`: its people */
async function loadWithSettlement(dest: string, buildings: PlacedBuilding[] = [], where?: Spot): Promise<Villager[]> {
  const { founding, giver } = SETTLEMENTS[dest];
  const people = founding.residents.map((r) => ({ ...r, world: dest }));
  const { x, z } = where ?? NPC_BY_ID[giver];
  game().newGame(HERO);
  useGameStore.setState({ villagers: [WAT, ...people], claimedWorlds: { [dest]: { x, z: z + (where ? 0 : 3), groundY: GROUND_Y } }, buildings });
  game().loadFromSave(game().toSave());
  world = await mountScene([createElement(AiRuntime, { key: 'ai' }), createElement(Villagers, { key: 'folk' })]);
  return people;
}
const seconds = (n: number) => world!.frames(n * 30);
async function travel(dest: string) {
  const { x, z } = game().claimedWorlds[dest];
  Object.assign(playerState, { x, z: z - 6 });
  await world!.change(() => {
    useGameStore.setState({ destination: dest });
    mountGround(dest, plate(x, GROUND_Y, z, 60));
  });
  await seconds(1);
}
/** where the scene has them */
const drawn = (v: Villager) => world!.scene.getObjectByName(v.name)!.getWorldPosition(new THREE.Vector3());
const homeOf = (v: Villager) => villagerHomeSpot(v.id, v.world, game().claimedWorlds);

beforeEach(() => {
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(23)); // (so that whatever goes wrong once does so again)
  vi.spyOn(audio, 'play').mockImplementation(() => undefined as never);
  Object.assign(playerState, { x: 0, z: 26 });
  Object.assign(worldEnv, { time: NOON, night: 0, rain: 0 });
});
afterEach(async () => {
  await world?.unmount();
  world = null;
  useEnemyStore.getState().clear();
  unmountGround();
  agentManager.clear();
  Object.assign(worldEnv, { time: NOON, night: 0, rain: 0 });
  vi.restoreAllMocks();
});

describe('at home', () => {
  const FOLK: Villager[] = [WAT, { id: 'home2', name: 'Hob', job: 'lumberjack' }, { id: 'home3', name: 'Edda', job: 'farmer' }, { id: 'home4', name: 'Osric', job: 'builder' }];
  const HOUSE = { x: 14, z: 10 }, FIRE = { x: -10, z: 6 }, SITE = { x: 4, z: -14 };
  const piece = (id: string, type: string, at: Spot, built = 1): PlacedBuilding => ({ id, type, ...at, rot: 0, built });
  const seen = (v: Villager) => world!.scene.getObjectByName(v.name)!.parent!.visible;
  async function atHome(buildings: PlacedBuilding[], ...more: React.ReactNode[]) {
    game().newGame(HERO);
    useGameStore.setState({ villagers: FOLK, nodes: [], buildings });
    rebuildNav();
    world = await mountScene([createElement(AiRuntime, { key: 'ai' }), createElement(Villagers, { key: 'folk' }), ...more]);
    await seconds(2);
  }

  it('they come to the fire after work, and go to bed at ten', async () => {
    const beds = FOLK.map((_, i) => piece(`b${i}`, 'bed', { x: 6 + 3 * i, z: 20 }));
    await atHome([piece('f1', 'campfire', FIRE), ...beds]);
    Object.assign(worldEnv, { time: 21 / 24, night: 1 });
    await seconds(45);
    expect(FOLK.map((v) => apart(drawn(v), FIRE) < 2.4)).toEqual(FOLK.map(() => true));
    for (const v of FOLK) agentManager.get(v.id)!.bb.needs.energy = 1; // (nobody sits up for not being tired)
    worldEnv.time = 22.1 / 24;
    await seconds(120); // (one in fifteen evenings somebody is still on the way after sixty)
    const own = FOLK.map((v) => game().buildings.find((b) => b.owner === v.id)!);
    expect(new Set(own).size).toBe(FOLK.length);
    expect(FOLK.map((v, i) => apart(drawn(v), own[i]) < 1)).toEqual(FOLK.map(() => true));
  });

  it('they run into a house when it rains, all but the builder, and come out when it is over', async () => {
    await atHome([piece('s1', 'storehouse', HOUSE), piece('w1', 'fence', SITE, 0.2)]);
    worldEnv.rain = 1;
    await seconds(30);
    const builder = FOLK[3], others = FOLK.slice(0, 3);
    expect(FOLK.map((v) => [v.name, seen(v), !!villagerAt(v)])).toEqual(FOLK.map((v) => [v.name, v === builder, v === builder]));
    for (const v of others) expect(apart(drawn(v), HOUSE)).toBeLessThan(3.2); // (at its door)
    expect(apart(drawn(builder), SITE)).toBeLessThan(2);

    worldEnv.rain = 0;
    await seconds(1);
    expect(FOLK.map((v) => [v.name, seen(v)])).toEqual(FOLK.map((v) => [v.name, true]));

    // at night they are in bed, and a shower gets nobody up
    worldEnv.time = 0.98;
    await seconds(40);
    worldEnv.rain = 1;
    await seconds(20);
    for (const v of FOLK) expect([v.name, seen(v), apart(drawn(v), homeOf(v)) < 1]).toEqual([v.name, true, true]);
  });

  it('they lie in their beds, and in a hut only whoever goes in sees them', async () => {
    const [wat, hob] = FOLK, bed = piece('b1', 'bed', { x: 8, z: 20 }), hut = piece('h1', 'hut', { x: -8, z: 20 });
    await atHome([piece('b2', 'bed', { x: 14, z: 20 }), bed, hut]);
    Object.assign(worldEnv, { time: 0.98, night: 1 });
    await seconds(50);
    const own = (id: string) => FOLK.find((v) => v.id === game().buildings.find((b) => b.id === id)!.owner)!;
    /** which way their head is from their feet */
    const head = (v: Villager) => new THREE.Vector3(0, 1, 0).applyQuaternion(world!.scene.getObjectByName(v.name)!.getWorldQuaternion(new THREE.Quaternion()));
    const inBed = own('b1'), inHut = own('h1');
    expect([seen(inBed), seen(inHut)]).toEqual([true, false]);
    // on their back, the head at the back of the bed and all of them on it
    expect(head(inBed).z).toBeCloseTo(-1, 6);
    expect([drawn(inBed).x, drawn(inBed).y > 0.6, drawn(inBed).z - bed.z < 1.5, drawn(inBed).z - bed.z > 0]).toEqual([bed.x, true, true, true]);

    await world!.change(() => { game().enterInterior('h1'); });
    await seconds(1);
    const room = pocketFor('hut', 'h1');
    expect([seen(inHut), seen(inBed), apart(drawn(inHut), room) < 2.6, head(inHut).y.toFixed(3)]).toEqual([true, true, true, '0.000']);

    // up in the morning, on their feet
    await world!.change(() => { game().exitInterior(); });
    worldEnv.time = 0.3;
    await seconds(3);
    expect([wat, hob, inBed, inHut].map((v) => [seen(v), head(v).y > 0.99])).toEqual([1, 2, 3, 4].map(() => [true, true]));
  });

  it('whoever comes into a house out of the rain finds them there, each on a spot of their own', async () => {
    await atHome([piece('s1', 'storehouse', HOUSE)]);
    worldEnv.rain = 1;
    await seconds(30);
    await world!.change(() => { game().enterInterior('s1'); });
    await seconds(1);
    const room = pocketFor('storehouse', 's1'), at = FOLK.map(drawn);
    expect(FOLK.map(seen)).toEqual(FOLK.map(() => true));
    for (const [i, one] of at.entries()) {
      expect([Math.abs(one.x - room.x) < 2, Math.abs(one.z - room.z) < 2.5]).toEqual([true, true]);
      for (const other of at.slice(i + 1)) expect(apart(one, other)).toBeGreaterThan(0.7);
    }
  });

  it('a raid gets them out of the house, and a skeleton at its door does not', async () => {
    await atHome([piece('s1', 'storehouse', HOUSE)]);
    worldEnv.rain = 1;
    await seconds(30);
    useEnemyStore.getState().spawn('skeleton', HOUSE.x + 2, HOUSE.z + 4);
    await seconds(5);
    expect(FOLK.map(seen)).toEqual(FOLK.map(() => false));
    useEnemyStore.getState().spawn('bandit', 60, 60, true);
    await seconds(2);
    expect(FOLK.map(seen)).toEqual(FOLK.map(() => true));
  });

  /** how far off from looking at the player somebody is drawn */
  const offPlayer = (v: Villager) => {
    const { x, z } = drawn(v), looks = new THREE.Vector3(0, 0, 1).applyQuaternion(world!.scene.getObjectByName(v.name)!.getWorldQuaternion(new THREE.Quaternion()));
    return Math.abs(wrapAngle(Math.atan2(looks.x, looks.z) - Math.atan2(playerState.x - x, playerState.z - z)));
  };

  it('they have supper by the fire in the evening, each in their own time, from what the stores have for them', async () => {
    await atHome([piece('f1', 'campfire', FIRE)]);
    useGameStore.setState({ inventory: { bread: 5, pottage: 4 } }); // three for them, and there are four of them
    Object.assign(worldEnv, { time: 20.8 / 24, night: 1 });
    await seconds(60);
    const fed = game().villagers.filter((v) => v.ateOn === worldEnv.dayCount);
    expect([fed.length, game().inventory.bread, game().inventory.pottage]).toEqual([3, 3, 3]);
    for (const v of game().villagers) expect(apart(drawn(v), FIRE)).toBeLessThan(2.4);
  });

  it('they sit down to it at a long table, on the bench and looking across, and get up to stand by the fire', async () => {
    const table = piece('t1', 'long_table', { x: -4, z: 12 }), sat = new Map<string, { off: number; turned: number; seat: Seat }>();
    await atHome([piece('f1', 'campfire', FIRE), table]);
    useGameStore.setState({ inventory: { bread: 9 } });
    Object.assign(worldEnv, { time: 20.8 / 24, night: 1 });
    const figure = (v: Villager) => world!.scene.getObjectByName(v.name)!;
    for (let t = 0; t < 40; t++) {
      await seconds(1);
      for (const v of FOLK) {
        const { stance } = figure(v).userData, on = villagerMobs[v.id].sits, at = drawn(v);
        if (stance !== ON_A_SEAT || !on) continue;
        sat.set(v.id, { off: at.distanceTo(new THREE.Vector3(on.x, on.y - UNDER_THE_SEAT, on.z)), turned: Math.abs(wrapAngle(figure(v).getWorldQuaternion(new THREE.Quaternion()).angleTo(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, figureTurn(on.yaw), 0))))), seat: on });
      }
    }
    expect([...sat.keys()].sort()).toEqual(FOLK.map((v) => v.id).sort());
    expect(new Set([...sat.values()].map(({ seat }) => `${seat.x} ${seat.z}`)).size).toBe(FOLK.length);
    for (const { off, turned } of sat.values()) expect([off, turned]).toEqual([expect.closeTo(0, 3), expect.closeTo(0, 3)]);
    expect(game().inventory.bread).toBe(5);
    await seconds(25);
    for (const v of FOLK) expect([figure(v).userData.stance, apart(drawn(v), FIRE) < 2.4], v.name).toEqual([null, true]);
  });

  it('they spend the evening in the tavern, out of sight, and whoever goes in finds each on a seat of their own; at ten they go to bed', async () => {
    await atHome([piece('f1', 'campfire', FIRE), piece('p1', 'tavern', HOUSE)]);
    useGameStore.setState({ inventory: { bread: 9 } });
    Object.assign(worldEnv, { time: 20.8 / 24, night: 1 });
    await seconds(40);
    expect(FOLK.map(seen)).toEqual(FOLK.map(() => false));
    expect([game().inventory.bread, FOLK.map((v) => aboutNow(v.id))]).toEqual([5, FOLK.map(() => 'at the tavern')]);

    const { x, z } = pocketFor('tavern', 'p1');
    await world!.change(() => { game().enterInterior('p1'); Object.assign(playerState, { x, z: z - 3 }); });
    await seconds(1);
    const figure = (v: Villager) => world!.scene.getObjectByName(v.name)!;
    const { yaw, ...seat } = seatsIn(game().buildings[1])[0], far = (v: Villager) => drawn(v).distanceTo(new THREE.Vector3(seat.x, seat.y - UNDER_THE_SEAT, seat.z));
    expect(FOLK.map((v) => [seen(v), figure(v).userData.stance])).toEqual(FOLK.map(() => [true, ON_A_SEAT]));
    expect(FOLK.map(far)[0]).toBeCloseTo(0, 3);
    expect(Math.abs(wrapAngle(figureTurn(yaw) - new THREE.Euler().setFromQuaternion(figure(WAT).getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y))).toBeLessThan(0.001);
    expect(Math.min(...FOLK.flatMap((v, i) => FOLK.slice(i + 1).map((other) => apart(drawn(v), drawn(other)))))).toBeGreaterThan(1);
    // (and whoever is spoken to stays as they sit)
    const before = drawn(WAT);
    await world!.change(() => { talkTo(WAT.id); });
    await seconds(2);
    expect([inTalk.with, drawn(WAT).distanceTo(before) < 0.001, figure(WAT).userData.stance]).toEqual([WAT.id, true, ON_A_SEAT]);
    await world!.change(() => { closeTalk(); game().exitInterior(); });

    // ...and come out one by one: nobody steps on anybody's toes at the door
    let nearest = Infinity;
    for (let t = 0; t < 10; t++) {
      worldEnv.time = 22 / 24 + t / worldEnv.dayLength;
      await seconds(1);
      const out = FOLK.filter(seen).map(drawn);
      nearest = Math.min(nearest, ...out.flatMap((a, i) => out.slice(i + 1).map((b) => apart(a, b))));
    }
    expect(FOLK.map((v) => [seen(v), figure(v).userData.stance])).toEqual(FOLK.map(() => [true, null]));
    expect(nearest).toBeGreaterThan(0.7);
  });

  it('they are in the tavern when the player comes home in the evening, though nobody saw them go', async () => {
    await atHome([piece('f1', 'campfire', FIRE), piece('p1', 'tavern', HOUSE)]);
    Object.assign(worldEnv, { time: 20.5 / 24, night: 1 });
    const { x, z } = NPC_BY_ID[SETTLEMENTS['template-08'].giver];
    await world!.change(() => { useGameStore.setState({ destination: 'template-08' }); mountGround('template-08', plate(x, GROUND_Y, z, 60)); Object.assign(playerState, { x, z }); });
    await seconds(60);
    await world!.change(() => { useGameStore.setState({ destination: null }); unmountGround(); Object.assign(playerState, { x: 0, z: 26 }); });
    await seconds(2);
    expect(FOLK.map((v) => villagerMobs[v.id].indoors)).toEqual(FOLK.map(() => 'p1'));
  });

  it('they leave their work for a feast, sit down to it with the guests, and go back to it when it is over', async () => {
    await atHome([piece('f1', 'campfire', FIRE), piece('s1', 'storehouse', SITE, 0.2)], createElement(Roads, { key: 'roads' }));
    useGameStore.setState({ inventory: { bread: 12, wood: 99, stone: 99, plank: 99 }, chronicle: [] });
    Object.assign(playerState, { x: FIRE.x, z: FIRE.z + 3, yaw: 0 });
    worldEnv.time = NOON;
    await world!.change(callFeast);
    for (let t = 0; t < 60 && feastNow()?.part === 'comes'; t++) await seconds(1);
    await seconds(8);
    const figure = (name: string) => world!.scene.getObjectByName(name)!, at = (name: string) => figure(name).getWorldPosition(new THREE.Vector3());
    const guests = useRoad.getState().folk.filter((f) => f.what === 'a guest at your feast'), all = [...FOLK, ...guests].map(({ name }) => name);
    expect([feastNow()?.part, guests.length, new Set(all).size]).toEqual(['eats', 4, 8]);
    // (eight seats: one for each of them, and nobody on anybody else)
    for (const name of all) {
      const on = feastNow()!.places.filter(({ seat }) => seat && at(name).distanceTo(new THREE.Vector3(seat.x, seat.y - UNDER_THE_SEAT, seat.z)) < 0.02);
      expect([name, figure(name).userData.stance, on.length]).toEqual([name, ON_A_SEAT, 1]);
    }
    expect(Math.min(...all.flatMap((a, i) => all.slice(i + 1).map((b) => apart(at(a), at(b)))))).toBeGreaterThan(1);
    for (let t = 0; t < 90 && feastNow()?.part === 'eats'; t++) await seconds(1);
    await seconds(12);
    expect(FOLK.map((v) => [figure(v.name).userData.stance, agentManager.get(v.id)?.bb.currentActionId === 'go_to_feast'])).toEqual(FOLK.map(() => [null, false]));
  });

  it('and on the way there and back nobody climbs over a bench or walks through what is set out, whichever side the player calls from', async () => {
    const folk = Array.from({ length: 8 }, (_, i): Villager => ({ ...FOLK[0], id: `f${i}`, name: `Hand ${i}` }));
    for (const turn of [0.5, 2.6, 4.1]) {
      await atHome([piece('f1', 'campfire', FIRE)], createElement(Roads, { key: 'roads' }));
      Object.assign(playerState, { x: FIRE.x + 3 * Math.sin(turn), z: FIRE.z + 3 * Math.cos(turn), yaw: 0 });
      worldEnv.time = NOON;
      await world!.change(() => { useGameStore.setState({ villagers: folk, inventory: { bread: 12 }, chronicle: [] }); callFeast(); });
      const climbed = new Set<string>(), through = new Set<string>();
      for (let t = 0; t < 850 && feastNow(); t++) {
        await world!.frames(6);
        const came = useRoad.getState().folk.filter((f) => /feast|minstrel/.test(f.what));
        for (const { id, name } of [...folk, ...came]) {
          const figure = world!.scene.getObjectByName(name), own = feastNow()?.taken.get(id)?.seat;
          if (!figure || figure.userData.stance) continue;
          const { x, y, z } = figure.getWorldPosition(new THREE.Vector3()), by = solidsIn(null).filter((s) => Math.hypot(s.x - x, s.z - z) < s.shape.reach + 1);
          if (own && apart({ x, z }, own) < 1) continue; // (they sit down, or get up)
          if (y > 0.05) climbed.add(`${name} at ${t / 5} s`);
          if (!roomFor(by, [], x, z, { r: 0.05, low: 0.6, high: 1.5 })) through.add(`${name} at ${t / 5} s`);
        }
      }
      expect([[...climbed], [...through], game().villagers.length], `${turn}`).toEqual([[], [], 8]);
      await world!.unmount();
      world = null;
      agentManager.clear();
      runSessionResetHooks();
    }
  });

  it('nobody climbs over a bench or a table or sits down where somebody sits, however close together two of them stand and however many come', async () => {
    const folk = Array.from({ length: 8 }, (_, i): Villager => ({ ...FOLK[0], id: `f${i}`, name: `Guest ${i}` }));
    for (const [x, z, fire] of [[0, 12, true], [0, 12, false], [1, 12, true], [-4, 15, true]] as const) {
      await atHome([piece('t1', 'long_table', { x: -4, z: 12 }), piece('t2', 'long_table', { x, z }), ...(fire ? [piece('f1', 'campfire', FIRE)] : [])]);
      await world!.change(() => { useGameStore.setState({ villagers: folk, inventory: { bread: 20 } }); });
      Object.assign(worldEnv, { time: 20.8 / 24, night: 1 });
      const climbed = new Set<string>(), shared = new Set<string>();
      for (let t = 0; t < 300; t++) {
        await world!.frames(6);
        for (const v of folk) if (!world!.scene.getObjectByName(v.name)!.userData.stance && drawn(v).y > 0.05 && !villagerMobs[v.id].sits) climbed.add(`${v.name} at ${t / 5} s`);
        const on = folk.flatMap(({ id }) => { const { sits } = villagerMobs[id]; return sits ? [`${sits.x} ${sits.z}`] : []; });
        for (const seat of on) if (on.filter((one) => one === seat).length > 1) shared.add(seat);
      }
      expect([[...climbed], [...shared]], `${x} ${z} ${fire}`).toEqual([[], []]);
      if (fire) expect(game().villagers.map((v) => v.ateOn), `${x} ${z}`).toEqual(folk.map(() => worldEnv.dayCount));
      await world!.unmount();
      world = null;
      agentManager.clear();
    }
  });

  it('whoever is spoken to as they sit down or get up does that first, and turns to the player once they stand', async () => {
    const [wat] = FOLK, figure = () => world!.scene.getObjectByName(wat.name)!;
    await atHome([piece('t1', 'long_table', { x: 0, z: 10 })]);
    useGameStore.setState({ inventory: { bread: 9 } });
    Object.assign(worldEnv, { time: 20.8 / 24, night: 1 });
    for (let t = 0; t < 1800 && !villagerMobs[wat.id].sits; t++) await world!.frames(1);
    await world!.frames(4);
    const seat = villagerMobs[wat.id].sits!;
    expect(apart(drawn(wat), seat)).toBeGreaterThan(0.1);
    talkTo(wat.id);
    await seconds(1);
    expect([apart(drawn(wat), seat), figure().userData.stance]).toEqual([expect.closeTo(0, 3), ON_A_SEAT]);
    const looks = figure().getWorldQuaternion(new THREE.Quaternion());
    Object.assign(playerState, { x: seat.from.x, z: seat.from.z - 2 }); // (they do not turn round on the bench)
    await seconds(20);
    expect([figure().getWorldQuaternion(new THREE.Quaternion()).angleTo(looks), apart(drawn(wat), seat)]).toEqual([expect.closeTo(0, 3), expect.closeTo(0, 3)]);
    closeTalk();
    for (let t = 0; t < 300 && villagerMobs[wat.id].sits; t++) await world!.frames(1);
    await world!.frames(4);
    talkTo(wat.id);
    await seconds(3);
    expect([apart(drawn(wat), seat.from) < 0.25, figure().userData.stance, drawn(wat).y, offPlayer(wat) < 0.05]).toEqual([true, null, 0, true]);
    closeTalk();
  });

  it('whoever is talked to at table stays as they sit', async () => {
    const table = piece('t1', 'long_table', { x: 0, z: 10 }), [wat] = FOLK;
    await atHome([table]);
    useGameStore.setState({ inventory: { bread: 9 } });
    Object.assign(worldEnv, { time: 20.8 / 24, night: 1 });
    for (let t = 0; t < 60 && !villagerMobs[wat.id].sits; t++) await seconds(1);
    await seconds(1);
    const seat = villagerMobs[wat.id].sits!, at = drawn(wat);
    expect(apart(at, seat)).toBeLessThan(0.01);
    talkTo(wat.id);
    expect(inTalk.with).toBe(wat.id);
    await seconds(20); // (the meal is over long ago)
    expect([apart(drawn(wat), at), world!.scene.getObjectByName(wat.name)!.userData.stance]).toEqual([expect.closeTo(0, 3), ON_A_SEAT]);
    closeTalk();
    await seconds(1);
    expect([apart(drawn(wat), at) > 0.5, world!.scene.getObjectByName(wat.name)!.userData.stance]).toEqual([true, null]);
  });

  it('rain breaks supper off, and they run for a house', async () => {
    await atHome([piece('f1', 'campfire', FIRE), piece('s1', 'storehouse', HOUSE)]);
    useGameStore.setState({ inventory: { bread: 9 } });
    Object.assign(worldEnv, { time: 21 / 24, night: 1 });
    await seconds(4);
    expect(FOLK.map((v) => aboutNow(v.id))).toContain('at supper');
    worldEnv.rain = 1;
    await seconds(1);
    expect(FOLK.map((v) => aboutNow(v.id))).toEqual(FOLK.map(() => 'out of the rain'));
  });

  it('whoever is talked to stands and looks at the player, and goes on their way when it is over', async () => {
    await atHome([piece('f1', 'campfire', FIRE)]);
    Object.assign(worldEnv, { time: 21 / 24, night: 1 });
    await seconds(1);
    const [wat, ...others] = FOLK, from = drawn(wat), were = others.map(drawn);
    expect(apart(from, FIRE)).toBeGreaterThan(5);
    Object.assign(playerState, { x: from.x + 2, z: from.z + 1 });
    talkTo(wat.id);
    await seconds(10);
    expect([apart(drawn(wat), from) < 0.1, offPlayer(wat) < 0.05, others.some((v, i) => apart(drawn(v), were[i]) > 1)]).toEqual([true, true, true]);
    Object.assign(playerState, { x: from.x - 2, z: from.z });
    await seconds(2);
    expect(offPlayer(wat)).toBeLessThan(0.05);
    closeTalk();
    await seconds(40);
    expect(apart(drawn(wat), FIRE)).toBeLessThan(2.4);
  });

  it('whoever is talked to is not already where they would go, when it rains or grows late: they walk there afterwards', async () => {
    await atHome([piece('s1', 'storehouse', HOUSE), piece('b1', 'bed', { x: HOUSE.x, z: HOUSE.z + 9 })]);
    await seconds(2);
    const [wat] = FOLK, from = drawn(wat);
    expect(apart(from, HOUSE)).toBeGreaterThan(10);
    Object.assign(playerState, { x: from.x + 2, z: from.z });
    for (const turns of [{ rain: 1 }, { rain: 0, time: 22.5 / 24, night: 1 }]) {
      talkTo(wat.id);
      Object.assign(worldEnv, turns);
      const at = drawn(wat);
      await seconds(6);
      expect([inTalk.with, villagerMobs[wat.id].indoors, villagerMobs[wat.id].abed]).toEqual([wat.id, undefined, undefined]);
      closeTalk();
      await seconds(1);
      expect(apart(drawn(wat), at)).toBeLessThan(3);
    }
  });

  it('whoever was at something turns back to it when the talk is over, and not at one stroke', async () => {
    await atHome([piece('f1', 'campfire', FIRE)]);
    const [wat] = FOLK, agent = agentManager.get(wat.id)!;
    await seconds(1);
    vi.spyOn(agent, 'intent', 'get').mockReturnValue({ type: 'PLAY_ANIM', clip: 'anim_g_swordswish', loop: true } as never);
    agent.yaw = 0;
    await seconds(1);
    const at = drawn(wat);
    Object.assign(playerState, { x: at.x, z: at.z + 2 }); // behind them
    const turned = () => { const p = { ...playerState }; Object.assign(playerState, { x: at.x, z: at.z - 9 }); const off = offPlayer(wat); Object.assign(playerState, p); return off; };
    expect(turned()).toBeLessThan(0.05);
    talkTo(wat.id);
    await seconds(3);
    expect(offPlayer(wat)).toBeLessThan(0.05);
    closeTalk();
    await world!.frames(2);
    expect(turned()).toBeGreaterThan(1.5);
    await seconds(3);
    expect(turned()).toBeLessThan(0.05);
  });

  it('whoever is in a house keeps their spot there, whoever comes in after them, and does not run as a talk ends', async () => {
    await atHome([piece('s1', 'storehouse', HOUSE)]);
    const last = FOLK.at(-1)!, inside = () => FOLK.filter((v) => villagerMobs[v.id].indoors === 's1');
    // the last of them is in there first
    for (const v of FOLK) if (v !== last) useGameStore.setState({ villagers: game().villagers.filter((one) => one.id !== v.id) });
    worldEnv.rain = 1;
    await seconds(30);
    await world!.change(() => { game().enterInterior('s1'); });
    await seconds(1);
    const at = drawn(last);
    Object.assign(playerState, { x: at.x + 1, z: at.z + 1 });
    talkTo(last.id);
    await world!.change(() => { useGameStore.setState({ villagers: FOLK }); });
    await seconds(30);
    expect([inside().length > 2, inTalk.with, apart(drawn(last), at) < 0.01]).toEqual([true, last.id, true]);
    const spots = inside().map(drawn);
    for (const [i, one] of spots.entries()) for (const other of spots.slice(i + 1)) expect(apart(one, other)).toBeGreaterThan(0.7);
    closeTalk();
    for (let i = 0; i < 20; i++) {
      await world!.frames(1);
      expect(villagerMobs[last.id].clip).not.toBe('anim_c_run');
    }
    expect(apart(drawn(last), at)).toBeLessThan(0.01);
  });

  it('they talk in a house as well, and a raid ends every talk', async () => {
    await atHome([piece('s1', 'storehouse', HOUSE)]);
    worldEnv.rain = 1;
    await seconds(30);
    await world!.change(() => { game().enterInterior('s1'); });
    await seconds(1);
    const [wat] = FOLK, at = drawn(wat);
    Object.assign(playerState, { x: at.x + 1, z: at.z + 1 });
    talkTo(wat.id);
    await seconds(2);
    expect([inTalk.with, apart(drawn(wat), at) < 0.01, offPlayer(wat) < 0.05]).toEqual([wat.id, true, true]);
    useEnemyStore.getState().spawn('bandit', 60, 60, true);
    await seconds(1);
    expect([inTalk.with, game().panel]).toEqual([null, 'none']);
  });
});

describe('while the player is away', () => {
  const WORLD = 'template-01', STALL = { x: 20, z: -12 }, SITES = [{ x: -18, z: 12 }, { x: 24, z: 20 }];
  const MERCHANT: Villager = { id: 'home2', name: 'Berta', job: 'merchant' }, BUILDER: Villager = { id: 'home3', name: 'Osric', job: 'builder' };
  const away = (where: string | null) => world!.change(() => { useGameStore.setState({ destination: where }); });

  it('everybody is found where they had got to, and not at their doorstep', async () => {
    game().newGame(HERO);
    useGameStore.setState({ villagers: [WAT, MERCHANT], nodes: [], buildings: [{ id: 's', type: 'market_stall', ...STALL, rot: 0, built: 1 }] });
    rebuildNav();
    world = await mountScene([createElement(AiRuntime, { key: 'ai' }), createElement(Villagers, { key: 'folk' })]);
    await seconds(40);
    expect(apart(drawn(MERCHANT), STALL)).toBeLessThan(2);
    expect(apart(homeOf(MERCHANT), STALL)).toBeGreaterThan(6);
    mountGround(WORLD, plate(0, GROUND_Y, 0, 60));
    await away(WORLD);
    await seconds(10);
    expect(world!.scene.getObjectByName('Berta')).toBeUndefined();
    await away(null);
    await world!.frames(1);
    expect(apart(drawn(MERCHANT), STALL)).toBeLessThan(2);
  });

  it('a merchant earns and a builder builds, wherever they were as the player left', () => {
    game().newGame(HERO);
    useGameStore.setState({
      villagers: [MERCHANT, BUILDER], destination: WORLD,
      buildings: [{ id: 's', type: 'market_stall', ...STALL, rot: 0, built: 1 }, ...SITES.map((at, i) => ({ id: `n${i}`, type: 'stonewall', ...at, rot: 0 as const, built: 0 }))],
    });
    for (const { id } of [MERCHANT, BUILDER]) villagerMobs[id] = { x: 0, z: 40 };
    const gold = game().inventory.gold ?? 0, day = () => { for (let s = 0; s < 600; s++) game().tickVillagers(0.5); };
    day();
    expect(game().inventory.gold ?? 0).toBeGreaterThan(gold);
    expect(game().buildings.map(({ built }) => built)).toEqual([1, 1, 1]);
    // (at home they have to be there)
    useGameStore.setState({ destination: null, buildings: game().buildings.map((b) => (b.id === 'n0' ? { ...b, built: 0 } : b)) });
    const { gold: had } = game().inventory;
    day();
    expect([game().inventory.gold, game().buildings[1].built]).toEqual([had, 0]);
  });
});

describe("a settlement's people", () => {
  // Their minds go on while the player is at the homestead, with nobody to be seen. In a loaded game they had started
  // from the homestead too: they set to work there, and that is where they were drawn, 3 km from the settlement.
  it.each(Object.keys(SETTLEMENTS))('%s: are to be found there in a loaded game, however long the player stays at home first', async (dest) => {
    const people = await loadWithSettlement(dest);
    await seconds(40);
    await travel(dest);
    for (let minute = 0; minute < 60; minute += 5) {
      for (const p of people) {
        expect([p.name, apart(drawn(p), homeOf(p)) < 30, drawn(p).y]).toEqual([p.name, true, GROUND_Y]);
      }
      await seconds(5);
    }
  });

  it('come along when their plot is brought in from where nobody can walk, and are not there before its ground is', async () => {
    const dest = 'template-08', giver = NPC_BY_ID[SETTLEMENTS[dest].giver];
    const people = await loadWithSettlement(dest, [], { x: giver.x + 420, z: giver.z - 280 });
    await seconds(20);
    await world!.change(() => { useGameStore.setState({ destination: dest }); });
    await seconds(1);
    expect(people.map((p) => world!.scene.getObjectByName(p.name))).toEqual(people.map(() => undefined));
    // as TemplateWorld.tsx does it when the landscape has loaded
    await world!.change(() => { mountGround(dest, plate(giver.x, GROUND_Y, giver.z, 80)); game().bringPlotIn(dest); });
    expect(apart(game().claimedWorlds[dest], giver)).toBeLessThan(1);
    for (let second = 0; second < 20; second++) {
      await seconds(1);
      for (const p of people) expect([p.name, apart(drawn(p), giver) < 25, drawn(p).y]).toEqual([p.name, true, GROUND_Y]);
    }
  });

  it('stay there in a raid on the homestead, whose own folk run for the middle of it', async () => {
    const people = await loadWithSettlement('template-08');
    await seconds(2);
    useEnemyStore.getState().spawn('bandit', 60, 60, true);
    await seconds(25);
    expect(apart(drawn(WAT), { x: 0, z: 0 })).toBeLessThan(1);
    await travel('template-08');
    for (const p of people) expect([p.name, apart(drawn(p), homeOf(p)) < 30]).toEqual([p.name, true]);
  });

  it("sleep in the settlement's bed, or at their own spot there with none left, and leave the homestead's alone", async () => {
    const { x, z } = NPC_BY_ID[SETTLEMENTS['template-08'].giver];
    const bed = (id: string, at: Spot, where?: string): PlacedBuilding => ({ id, type: 'bed', ...at, rot: 0, world: where });
    const there = { x: x + 5, z: z - 4 };
    const people = await loadWithSettlement('template-08', [bed('b901', { x: 9, z: 9 }), bed('b902', { x: 12, z: 9 }), bed('b903', there, 'template-08')]);
    await travel('template-08');
    Object.assign(worldEnv, { time: 0.98, night: 1 });
    await seconds(60);
    const asleep = people.filter((p) => apart(drawn(p), there) < 1);
    expect(asleep).toHaveLength(1);
    expect(game().buildings.map((b) => b.owner ?? null)).toEqual([WAT.id, null, asleep[0].id]);
    for (const p of people) if (p !== asleep[0]) expect([p.name, apart(drawn(p), homeOf(p)) < 1]).toEqual([p.name, true]);
  });
});
