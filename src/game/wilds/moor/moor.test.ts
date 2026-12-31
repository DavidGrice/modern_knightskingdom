// The Barrow Moor: the door of the Crypt, the lights over the pools and what they lead to, and the dead, who get up at dusk.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { walkFrom } from '@/testing/bricks';
import { begin, game } from '@/testing/session';
import { DUNGEON_UNLOCK_QUEST } from '../../dungeon';
import type { EnemyData } from '../../combat';
import { nightSkeletonDirector } from '../../directors/nightSkeletons';
import { worldEnv } from '../../env';
import { bricksSolidIn } from '../../ownPlaces';
import { playerState } from '../../playerState';
import { longOf } from '../../realm/lines';
import { LOTS } from '../../realm/plan';
import { deedsHere, doDeed } from '../deeds';
import { heldBy, isThere } from '../finds';
import { PLATE, STUD } from '../helpers';
import { wildY } from '../land';
import { AGAIN, forgetLights, keyOf, LEADS, lights, stepLights } from './lights';
import { ARRIVAL, BEFORE_THE_DOOR, DOOR, GRAVES, NAVE, PLANKS, POOLS } from './plan';

const PLACE = 'barrow-moor', LOT = LOTS[PLACE], said: string[] = [];
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  said.length = 0;
  begin({ destination: PLACE, dayCount: 3, completedQuests: [DUNGEON_UNLOCK_QUEST], notify: (text: string) => { said.push(text); } });
  worldEnv.dayCount = 3;
  forgetLights();
});

describe('the Barrow Moor', () => {
  it('lets one walk through the abbey to its altar, up to the door in the barrow, and over the planks', () => {
    const solids = bricksSolidIn(PLACE, 1, game().places).map((it) => ({ ...it, x: it.x - LOT.x, z: it.z - LOT.z })), ground = (x: number, z: number) => wildY(PLACE, (x + 0.5) * STUD, (z + 0.5) * STUD);
    const to = walkFrom(solids, { x: -300, z: -120, w: 570, d: 180 }, { x: Math.round(ARRIVAL.x / STUD), z: Math.round(ARRIVAL.z / STUD) }, ground);
    expect(to(NAVE.x + 14, NAVE.z + NAVE.d / 2)).toBeDefined();
    expect(to(DOOR.x + 5, DOOR.z)).toBeDefined();
    expect(to(DOOR.x + 1, DOOR.z)).toBeUndefined(); // (that is shut)
    expect(to(PLANKS.x + PLANKS.w / 2, PLANKS.z + 3)).toBeCloseTo((PLANKS.up + 1) * PLATE, 2);
    expect(wildY(PLACE, POOLS[0][0], POOLS[0][1] + 6)).toBeLessThan(POOLS[0][3] - 0.8);
  });

  it('has the door of the Crypt: shut for whoever has not earned it, and out of it one comes up again on the moor', () => {
    begin({ destination: PLACE, completedQuests: [] });
    expect(deedsHere(game())[0].t).toMatchObject({ id: 'crypt', actionable: false });
    doDeed('crypt', game());
    expect(game().destination).toBe(PLACE);
    begin({ destination: PLACE, completedQuests: [DUNGEON_UNLOCK_QUEST] });
    doDeed('crypt', game());
    expect(game().destination).toBe('dungeon');
    game().returnHome();
    expect([game().destination, playerState.pendingTeleport]).toEqual([PLACE, expect.objectContaining({ x: LOT.x + BEFORE_THE_DOOR.x, z: LOT.z + BEFORE_THE_DOOR.z })]);
    begin({ completedQuests: [DUNGEON_UNLOCK_QUEST] });
    game().enterDungeon();
    game().returnHome();
    expect(game().destination).toBe(null); // (who went down from home comes up at home)
  });
});

describe('the lights on the moor', () => {
  /** follows a light to where it goes, a few steps behind it */
  function follow(id: string, night = 1): void {
    const light = lights.find(({ lead }) => lead.id === id)!, at = { x: light.x + 3, z: light.z };
    for (let t = 0; t < 120 && !light.isThere; t += 0.1) {
      stepLights(0.1, at, night, game().places, 3, () => said.push('out'));
      const off = Math.hypot(light.x - at.x, light.z - at.z);
      if (off > 6) { at.x += ((light.x - at.x) / off) * 0.42; at.z += ((light.z - at.z) / off) * 0.42; }
    }
  }

  it('do not come out by day, and wait by night for somebody to follow them', () => {
    follow('south', 0.2);
    expect(lights.every(({ glow, far }) => glow === 0 && far === 0)).toBe(true);
    stepLights(3, { x: 900, z: 900 }, 1, game().places, 3, () => {});
    expect(lights.every(({ glow, far }) => glow === 1 && far === 0)).toBe(true);
  });

  it('lead to a grave, where one digs once, and then not for some days', () => {
    follow('south');
    const { lead, x, z } = lights.find((one) => one.lead.id === 'south')!, key = keyOf('south');
    expect([x, z]).toEqual(lead.way.at(-1)!.map((v) => expect.closeTo(v, 0)));
    expect(deedsHere(game()).map(({ t }) => t.id)).toEqual(['crypt', key]);
    const before = { ...game().inventory };
    doDeed(key, game());
    expect(game().inventory).not.toEqual(before);
    expect(said.at(-1)).toMatch(/^In an old grave you find .+\.$/);
    expect([isThere(key, AGAIN, game().places, 3), isThere(key, AGAIN, game().places, 3 + AGAIN)]).toEqual([false, true]);
    expect(heldBy(key, game().places, [1, 2, 3])).toBe(heldBy(key, game().places, [1, 2, 3]));
  });

  it('or lead out over a pool, and go out there', () => {
    const [mere] = LEADS.filter(({ isTrue }) => !isTrue), [x, z] = mere.way.at(-1)!;
    expect(POOLS.some(([px, pz, r]) => Math.hypot(px - x, pz - z) < r)).toBe(true);
    follow(mere.id);
    expect(said).toEqual(['out']);
    expect(deedsHere(game()).map(({ t }) => t.id)).toEqual(['crypt']);
    expect(longOf(mere.way)).toBeGreaterThan(20);
  });
});

describe('the dead of the moor', () => {
  it('get up out of the graves round the player by night, a few at a time, and lie down at dawn', () => {
    const list: EnemyData[] = [], timer = { current: 0 }, { x, z } = GRAVES[20];
    const spawn = vi.fn((kind: string, sx: number, sz: number) => { list.push({ kind, world: PLACE, mob: { x: sx, z: sz, state: 'wander' } } as unknown as EnemyData); });
    Object.assign(playerState, { x: LOT.x + x * STUD, z: LOT.z + z * STUD });
    const tick = (night: number, times: number) => { worldEnv.night = night; for (let i = 0; i < times; i++) nightSkeletonDirector(game(), list, spawn as never, timer); };
    tick(0.2, 60);
    expect(spawn).not.toHaveBeenCalled();
    tick(1, 200);
    expect(list.length).toBe(5);
    for (const { mob } of list) expect(GRAVES.some((grave) => Math.hypot(LOT.x + grave.x * STUD - mob.x, LOT.z + (grave.z + 3) * STUD - mob.z) < 0.01)).toBe(true);
    tick(0.2, 1);
    expect(list.every(({ mob }) => mob.state === 'dying')).toBe(true);
    worldEnv.night = 0;
  });
});
