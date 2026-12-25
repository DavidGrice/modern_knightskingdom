import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { wrapAngle } from '@/lib/math';
import { foeFrame } from '@/testing/figure';
import { gameClock } from '../clock';
import { useEnemyStore, type EnemyData } from '../combat';
import { KEEP_SOCKETS } from '../data/keep';
import { crewSpot, type EngineAtWork } from '../engines';
import { EAST, figureTurn, yawTo } from '../facing';
import { playerState } from '../playerState';
import { stepShots, useSiegeStore } from '../siege';
import { useGameStore } from '../store/gameStore';
import type { CharacterConfig, PlacedBuilding } from '../types';
import { stepEnemy } from './step';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const DT = 1 / 30;
const piece = (id: string, x: number, z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type: 'stable', x, z, rot: 0, built: 1, ...over });
const build = (...buildings: PlacedBuilding[]) => useGameStore.setState({ buildings });
/** seconds gone by; when his engine let go; and what was struck, how hard, and when */
let now: number, loosed: number[], struck: [what: string, damage: number, at: number][];
const whatWasStruck = () => [...new Set(struck.map(([what]) => what))].sort();

/** a siege crew set up at (30, 0), his engine pointing east, away from the homestead; and his frames */
function crew() {
  useEnemyStore.getState().spawn('siegeCrew', 30, 0, true);
  const e = useEnemyStore.getState().enemies[0], engine = e.engine!;
  engine.yaw = engine.stands = EAST;
  const { x, z } = crewSpot(engine)!;
  Object.assign(e.mob, { x, z, yaw: EAST });
  const f = foeFrame(e);
  const run = (seconds: number, each: () => void = () => {}) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      now += DT;
      gameClock.advance(DT);
      stepEnemy(f, DT);
      if (useSiegeStore.getState().shots.some(({ at }) => at === gameClock.now())) loosed.push(now);
      stepShots();
      each();
    }
  };
  return { e, engine, f, run };
}
/** how far he is from where he has to stand */
const offPost = (e: EnemyData, engine: EngineAtWork) => { const p = crewSpot(engine)!; return Math.hypot(e.mob.x - p.x, e.mob.z - p.z); };
/** how far from pointing at (x, z) the engine is, in radians */
const off = (engine: EngineAtWork, x: number, z: number) => Math.abs(wrapAngle(yawTo(engine, { x, z }) - engine.yaw));

beforeEach(() => {
  [now, loosed, struck] = [0, [], []];
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({
    notify: () => {}, nodes: [],
    damageBuilding: (id: string, damage: number) => { struck.push([id, damage, now]); },
    damageKeepPart: (id: string, damage: number) => { struck.push([`keep ${id}`, damage, now]); },
  } as never);
  build();
  useEnemyStore.getState().clear();
  Object.assign(playerState, { x: -100, y: 0, z: 100 });
});
afterEach(() => { vi.restoreAllMocks(); });

describe("a siege crew's man and his engine", () => {
  it('is set up where he was sent, he at its crew\'s place, looking where it points', () => {
    useEnemyStore.getState().spawn('siegeCrew', 30, 0, true);
    const { engine, mob } = useEnemyStore.getState().enemies[0];
    expect(engine).toMatchObject({ x: 30, y: 0, z: 0, yaw: mob.yaw, stands: mob.yaw });
    expect(crewSpot(engine!)).toMatchObject({ x: mob.x, z: mob.z, y: 0 });
    expect(Math.hypot(mob.x - 30, mob.z), 'clear of it').toBeGreaterThan(1.5);
    expect([mob.homeX, mob.homeZ]).toEqual([mob.x, mob.z]);
    // nobody else brings one
    useEnemyStore.getState().spawn('bandit', 30, 0, true);
    expect(useEnemyStore.getState().enemies[1].engine).toBeUndefined();
  });

  it('turns it slowly on a piece of the homestead, going round with it, and looses it only once it points there', () => {
    build(piece('barn', 0, 0));
    const { e, engine, f, run } = crew();
    let yaw = engine.yaw;
    run(9, () => {
      expect([engine.x, engine.z]).toEqual([30, 0]);
      expect(Math.abs(wrapAngle(engine.yaw - yaw)), 'no faster than a man can turn it').toBeLessThanOrEqual(0.6 * DT + 1e-9);
      yaw = engine.yaw;
      expect(offPost(e, engine), 'he keeps up with it').toBeLessThan(0.6);
      if (loosed[0] === now) expect(off(engine, 0, 0)).toBeLessThan(0.03);
    });
    // half round, at 0.6 radians a second; and what it throws has 30 m to fly
    expect(loosed).toEqual([expect.closeTo(Math.PI / 0.6, 0)]);
    expect(struck).toEqual([['barn', 20, expect.any(Number)]]);
    expect(struck[0][2] - loosed[0]).toBeGreaterThan(30 / 17 - 0.3);
    expect(struck[0][2] - loosed[0]).toBeLessThan(3);
    // he is drawn where he is, looking the way it points
    expect([f.group.current!.position.x, f.group.current!.rotation.y]).toEqual([e.mob.x, figureTurn(e.mob.yaw)]);
    expect(Math.abs(wrapAngle(e.mob.yaw - engine.yaw))).toBeLessThan(0.05);
  });

  it('looses it again every 7 to 10 seconds', () => {
    build(piece('barn', 0, 0));
    crew().run(60);
    expect(loosed.length).toBeGreaterThan(4);
    for (let i = 1; i < loosed.length; i++) {
      const wait = loosed[i] - loosed[i - 1];
      expect(wait).toBeGreaterThan(7 - 0.1);
      expect(wait).toBeLessThan(10 + 0.1);
    }
  });

  it('strikes what stands at home and is finished, the pieces of the keep one by one', () => {
    build(piece('barn', 0, 0), piece('begun', 0, 20, { built: 0.5 }), piece('elsewhere', 0, -20, { world: 'template-08' }));
    const socket = KEEP_SOCKETS[0];
    useGameStore.setState({ keep: { x: 10, z: 40, y: 0, parts: { [socket.id]: 'corner_block' }, built: { [socket.id]: 1 } } } as never);
    crew().run(200);
    expect(whatWasStruck()).toEqual(['barn', `keep ${socket.id}`]);
  });

  it('turns it on something else when what it was turned on has fallen before it was loaded', () => {
    build(piece('barn', 0, 0));
    const { e, engine, run } = crew();
    run(1);
    expect(engine.mark?.id).toBe('barn');
    build(piece('mill', 30, 40)); // the barn is gone
    while (!struck.length && now < 12) run(DT);
    expect(whatWasStruck()).toEqual(['mill']);
    build();
    run(20); // and with nothing left to strike he stands by it
    expect([struck.length, loosed.length, offPost(e, engine)]).toEqual([1, 1, 0]);
  });

  it('is loosed only by his hand, though it is loaded and points there', () => {
    build(piece('barn', 0, 0));
    const { e, engine, run } = crew();
    engine.yaw = yawTo(engine, { x: 0, z: 0 });
    Object.assign(e.mob, { x: 30, z: 12, attackCd: 0 });
    let away = Infinity;
    run(8, () => { if (loosed[0] === now) away = offPost(e, engine); });
    expect([loosed.length, away]).toEqual([1, expect.closeTo(0, 1)]);
  });

  it('is left alone while he fights whoever comes up to him, and gone back to after that', () => {
    build(piece('barn', 0, 0));
    const { e, engine, run } = crew();
    run(3);
    const { yaw } = engine;
    Object.assign(playerState, { x: e.mob.x + 1, z: e.mob.z + 1 });
    run(4);
    expect([loosed, engine.yaw]).toEqual([[], yaw]);
    expect(Math.abs(wrapAngle(yawTo(e.mob, playerState) - e.mob.yaw))).toBeLessThan(0.05); // (he looks at him)
    e.mob.x += 6; // driven off
    Object.assign(playerState, { x: -100, z: 100 });
    run(1);
    expect(Math.abs(wrapAngle(yawTo(e.mob, crewSpot(engine)!) - e.mob.yaw)), 'he looks where he goes').toBeLessThan(0.1);
    run(11);
    expect([whatWasStruck(), offPost(e, engine)]).toEqual([['barn'], 0]);
  });
});
