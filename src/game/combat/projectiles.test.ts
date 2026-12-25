import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { audio } from '@/lib/audio';
import { standFoe, TORSO } from '@/testing/figure';
import { block, plate } from '@/testing/ground';
import {
  combatState, fireBolt, fireSpellBolt, playersShots, stepBolt, useBoltStore, useEnemyStore, type Bolt, type EnemyData, type EnemyKind,
} from '../combat';
import { layHomeGround, mountGround, unmountGround } from '../ground';
import { hitboxes, unregisterHitbox } from '../hitbox';
import { playerState } from '../playerState';
import { horses, mountHorse, registerHorse, resetRiding } from '../riding';
import { useGameStore } from '../store/gameStore';
import type { CharacterConfig, PlacedBuilding } from '../types';
import { CASTER_RANGE } from '../enemyAi/engage';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const RUINS = 'template-08';
const game = () => useGameStore.getState();
/** what was heard, and where */
let heard: unknown[][] = [];

/** a castle wall across the way north: its stone is 0.4 m thick, and its near face at z = -9.8 */
const wall = (over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id: 'w', type: 'stonewall', x: 0, z: -10, rot: 0, built: 1, ...over });
function foe(kind: EnemyKind, x: number, z: number, standY = 0): EnemyData {
  useEnemyStore.getState().spawn(kind, x, z);
  const e = useEnemyStore.getState().enemies.at(-1)!;
  Object.assign(e.mob, { yaw: 0, standY });
  standFoe(e);
  return e;
}
type Three = [x: number, y: number, z: number];
const shot = ([x, y, z]: Three, [vx, vy, vz]: Three, over: Partial<Bolt> = {}): Bolt => (
  { id: 1, kind: 'bolt', world: null, pos: { x, y, z }, vel: { x: vx, y: vy, z: vz }, age: 0, damage: 4, ...over }
);
/** flown, sixty steps a second, until it has stuck or there is no more of it; whether it is gone */
function fly(bolt: Bolt): boolean {
  let gone = false;
  while (!gone && bolt.stuckAt === undefined) gone = stepBolt(bolt, 1 / 60);
  return gone;
}
const place = ({ pos: { x, y, z } }: Bolt) => [x, y, z].map((v) => expect.closeTo(v, 6));

beforeEach(() => {
  heard = [];
  vi.spyOn(audio, 'play').mockImplementation(((name: string) => { heard.push([name]); return null; }) as never);
  vi.spyOn(audio, 'playAt').mockImplementation(((name: string, x: number, z: number) => { heard.push([name, x, z]); return null; }) as never);
  game().newGame(HERO);
  useGameStore.setState({ notify: () => {}, buildings: [] } as never);
  useEnemyStore.getState().clear();
  useBoltStore.setState({ bolts: [] });
  Object.assign(playerState, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
  Object.assign(combatState, { hp: combatState.maxHp, iframeUntil: 0, blocking: false });
});
afterEach(() => {
  for (const id of Object.keys(hitboxes)) unregisterHitbox(id);
  resetRiding();
  delete horses.mine;
  layHomeGround(null);
  unmountGround();
  vi.restoreAllMocks();
});

describe('a shaft in flight', () => {
  it('hits whoever stands right before a wall, though its step goes on into the wall, and nobody behind one', () => {
    useGameStore.setState({ buildings: [wall()] });
    const before = foe('cedric', 0, -9.7); // the front of him at -9.45
    const bolt = shot([0, 1.1, -1.4], [0, 0, -30]); // half a metre a step: from -9.4 to -9.9
    expect([fly(bolt), before.hp < before.maxHp, bolt.stuck?.mobId]).toEqual([false, true, before.id]);

    useEnemyStore.getState().clear();
    const behind = foe('cedric', 0, -12.5);
    const stopped = shot([0, 1.1, -1.4], [0, 0, -30]);
    expect([fly(stopped), behind.hp, stopped.stuck, stopped.pos.z]).toEqual([false, behind.maxHp, undefined, expect.closeTo(-9.8, 6)]);
  });

  it('hits the first of two on its way, not the first who came to the field', () => {
    const far = foe('cedric', 0, -6.2), near = foe('cedric', 0, -5.8);
    const bolt = shot([0, 1.1, 0], [0, 0, -120]); // two metres a step
    fly(bolt);
    expect([bolt.stuck?.mobId, near.hp < near.maxHp, far.hp]).toEqual([near.id, true, far.maxHp]);
  });

  it('stays in the wall it struck for a while, where one heard it strike', () => {
    useGameStore.setState({ buildings: [wall()] });
    const bolt = shot([1, 1.6, 0], [0, 0, -30]);
    fly(bolt);
    const at = place(bolt);
    expect([bolt.pos.x, bolt.pos.z, heard]).toEqual([1, expect.closeTo(-9.8, 6), [['brick_collide', 1, expect.closeTo(-9.8, 6)]]]);
    for (let t = 0; t < 7.9; t += 0.1) expect(stepBolt(bolt, 0.1)).toBe(false);
    expect(place(bolt)).toEqual(at);
    expect([stepBolt(bolt, 0.2), heard.length]).toEqual([true, 1]);
  });

  it('goes into the ground where the ground is: the meadow, a hillside, 15 m up in another world; and says nothing', () => {
    const down = shot([0, 1.45, 0], [20, -2, 0]);
    expect([fly(down), down.pos.y, down.pos.x > 5, heard]).toEqual([false, expect.closeTo(0, 6), true, []]);
    // a hill 6 m high with a flat top
    layHomeGround(new THREE.Group().add(block(20, 0, 8, 5, 6)));
    const over = shot([0, 8, 0], [20, -1, 0]);
    expect([fly(over), over.pos.y, heard]).toEqual([false, expect.closeTo(6, 5), []]);
    // and its steep side is as good as a wall
    const into = shot([0, 3, 0], [30, 0, 0]);
    expect([fly(into), into.pos.x, heard.length]).toEqual([false, expect.closeTo(12, 4), 1]);

    useGameStore.setState({ destination: RUINS } as never);
    mountGround(RUINS, plate(0, 15, 0, 60));
    const there = shot([0, 16.45, 0], [20, -2, 0], { world: RUINS });
    expect([fly(there), there.pos.y]).toEqual([false, expect.closeTo(15, 5)]);
  });

  it('is lost after three seconds, with nothing to land on', () => {
    useGameStore.setState({ destination: RUINS } as never);
    const bolt = shot([0, 16, 0], [20, 0, 0], { world: RUINS });
    expect([fly(bolt), bolt.stuckAt, bolt.age]).toEqual([true, undefined, expect.closeTo(3, 1)]);
  });
});

describe('a shaft in somebody', () => {
  it('stays in him while there is anything of him, and is gone with him', () => {
    const e = foe('cedric', 0, -5);
    const bolt = shot([0, 1.1, 0], [0, 0, -30]);
    fly(bolt);
    // in his back, for he looks north too, told in the frame of the joint it hangs from (his front is +z there)
    const { joint, at, way, mobId } = bolt.stuck!;
    expect([mobId, joint === hitboxes[e.id][0].joint, at.z, way.z]).toEqual([e.id, true, expect.closeTo(-TORSO.half[2], 9), expect.closeTo(1, 3)]);
    e.mob.state = 'dying'; // he falls to pieces, and it flies off in one of them
    for (let t = 0; t < 20; t += 0.5) expect(stepBolt(bolt, 0.5)).toBe(false);
    useEnemyStore.getState().remove(e.id);
    expect(stepBolt(bolt, 0.1)).toBe(true);
  });

  it('is in the horse if that is before its rider, and does him half the harm: he is over its neck, and level with another rider', () => {
    const rider = foe('mountedRaider', 0, -8), [, figure] = hitboxes[rider.id];
    useGameStore.setState({ inventory: { ...game().inventory, crossbow: 1, bolt: 3 } });
    /** how much of its harm a shot does him, and whether it is in him rather than in his horse */
    const loosed = (pitch: number) => {
      playerState.pitch = pitch;
      const { hp } = rider;
      fireBolt();
      const bolt = useBoltStore.getState().bolts.at(-1)!;
      fly(bolt);
      return [(hp - rider.hp) / bolt.damage, bolt.stuck?.joint === figure.joint];
    };
    expect([loosed(0), loosed(Math.atan2(2.15 - 1.45, 8))]).toEqual([[0.5, false], [1, true]]);
    mountHorse(registerHorse('mine', 'a.obj', 0, 0).id);
    expect(loosed(0)).toEqual([1, true]);
  });
});

describe("the player's shots that are on their way", () => {
  it('are none that have stuck somewhere, and no spells at him: a dragon flying by is stung by neither', () => {
    const [flying, stuck, spell] = [shot([0, 9, 0], [0, 0, -30]), shot([0, 9, -9], [0, 0, -30], { id: 2, stuckAt: 0.3 }), shot([0, 9, 0], [0, 0, 22], { id: 3, kind: 'spell', hostile: true })];
    useBoltStore.setState({ bolts: [stuck, flying, spell] });
    expect(playersShots()).toEqual([flying]);
  });
});

describe("a caster's spell", () => {
  const cast = (e: EnemyData): Bolt => {
    fireSpellBolt(e, 2);
    return useBoltStore.getState().bolts.at(-1)!;
  };

  it('reaches a player who only stands there from as far as it is cast, and from up a hill or down it', () => {
    for (const [away, up, y] of [[CASTER_RANGE, 0, 0], [CASTER_RANGE, 8, 0], [10, 0, 7], [3, 0, 0]]) {
      playerState.y = y;
      const hp = combatState.hp, e = foe('caster', 0, -away, up);
      expect([fly(cast(e)), combatState.hp < hp], `${away} m off, ${up} m up, at one ${y} m up`).toEqual([true, true]);
      Object.assign(combatState, { hp: combatState.maxHp, iframeUntil: 0 });
    }
  });

  it('passes by one who has stepped aside, hits none of his own, and breaks on a wall', () => {
    const e = foe('caster', 0, -10), friend = foe('cedric', 0, -5), { hp } = combatState;
    const past = cast(e);
    playerState.x = 2;
    fly(past);
    expect([combatState.hp, friend.hp]).toEqual([hp, friend.maxHp]);

    useGameStore.setState({ buildings: [wall({ z: -5 })] });
    playerState.x = 0;
    const broken = cast(e);
    expect([fly(broken), combatState.hp, heard.at(-1)?.[0]]).toEqual([true, hp, 'brick_collide']);
  });
});
