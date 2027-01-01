// Where there is room by the wayside for a camp.
import { beforeEach, describe, expect, it } from 'vitest';
import { goTo, meet, onTheWay } from '@/testing/road';
import { GROUNDS } from '../data/grounds';
import { distanceToRoad, ROAD_HALF_WIDTH } from '../data/road';
import { POND } from '../data/world';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import type { ResourceNodeState, WaterFeature } from '../types';
import { setWaterworks } from '../waterworks';
import { DECK } from './deck';
import { begin as startMeeting } from './director';
import { useRoad } from './folk';
import { standable, wayside } from './spots';
import type { Berth } from './types';
import { alongWay, lengthOf, waysIn } from './ways';

const tree = (x: number, z: number): ResourceNodeState => ({ id: `t${x}${z}`, kind: 'tree', x, z, scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null });
let at: Berth, right: { x: number; z: number }, left: { x: number; z: number };
beforeEach(() => {
  at = onTheWay({}, {}, 40);
  useGameStore.setState({ nodes: [] });
  goTo(playerState, { x: playerState.x - at.along.x, z: playerState.z - at.along.z }); // (with their back to it)
  [right, left] = [4 + ROAD_HALF_WIDTH + 1, -4 - ROAD_HALF_WIDTH - 1].map((far) => ({ x: at.x - at.along.z * far, z: at.z + at.along.x * far }));
});

describe('room by the wayside', () => {
  it('is to the right of the way; to its left, if a tree is in the way there; and there is none, if one is on either side', () => {
    expect(wayside(null, at, 4)).toEqual(right);
    useGameStore.setState({ nodes: [tree(right.x + 3, right.z)] });
    expect(wayside(null, at, 4)).toEqual(left);
    useGameStore.setState({ nodes: [tree(right.x + 3, right.z), tree(left.x, left.z)] });
    expect(wayside(null, at, 4)).toBeNull();
  });

  it('is nowhere the player could see something turn up', () => {
    goTo({ x: at.x - at.along.x * 20, z: at.z - at.along.z * 20 }, right);
    expect(wayside(null, at, 4)).not.toEqual(right);
  });

  it('is never in the water, across a fence or on another road, and there is some nearly everywhere along the roads of home', () => {
    const berths = waysIn(null).flatMap((way) => Array.from({ length: Math.ceil(lengthOf(way) / 6) }, (_, i) => alongWay(way, i * 6)!));
    const camps = berths.flatMap((on) => {
      goTo({ x: on.x - on.along.x * 40, z: on.z - on.along.z * 40 }, { x: on.x - on.along.x * 90, z: on.z - on.along.z * 90 });
      return wayside(null, on, 4.5) ?? [];
    });
    expect(camps.length / berths.length).toBeGreaterThan(0.7); // (it is hilly out in the open country)
    for (const { x, z } of camps) {
      expect(Math.hypot(x - POND.x, z - POND.z)).toBeGreaterThan(POND.radius + 4.5);
      expect(distanceToRoad(x, z)).toBeGreaterThan(ROAD_HALF_WIDTH + 4.5);
      expect(GROUNDS.filter((g) => Math.abs(x - g.x) < g.halfX + 4.5 && Math.abs(z - g.z) < g.halfZ + 4.5)).toEqual([]);
    }
  });

  it('is there wherever a camp is set up', () => {
    let up = 0;
    for (const way of waysIn(null)) {
      for (let s = 10; s < lengthOf(way); s += 40) {
        const on = alongWay(way, s)!;
        goTo(on, { x: on.x + on.along.x, z: on.z + on.along.z });
        useRoad.setState({ folk: [], things: [], talk: null });
        if (!startMeeting(DECK.find((m) => m.id === 'campfire')!)) continue;
        up++;
        const [{ x, z }] = useRoad.getState().things;
        expect(distanceToRoad(x, z)).toBeGreaterThan(ROAD_HALF_WIDTH + 4.5);
      }
    }
    expect(up).toBeGreaterThan(20);
  });

  it('nobody stands in the pond, nor in water one has had dug', () => {
    expect(standable(null, POND)).toBe(false);
    expect(standable(null, right)).toBe(true);
    setWaterworks([{ id: 'w', x: right.x, z: right.z, halfX: 3, halfZ: 3 } as WaterFeature]);
    expect(standable(null, right)).toBe(false);
    setWaterworks([]);
  });

  it('is where a camp stands: whoever walks by has the road to themselves', () => {
    meet('campfire', at);
    const { things: [camp], folk } = useRoad.getState();
    for (const { x, z } of [camp, ...folk]) expect(distanceToRoad(x, z)).toBeGreaterThan(ROAD_HALF_WIDTH + 2);
    for (const f of folk) expect(Math.hypot(f.x - camp.x, f.z - camp.z)).toBeLessThan(2);
  });
});
