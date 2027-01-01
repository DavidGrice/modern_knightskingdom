// What stands about in the rooms and the worlds: as large as its file has it, nothing in or under anything else, and nothing
// in the way of whoever lives there.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { UNIT } from '@/lib/scale';
import { CEDRICS_ENGINES } from './cedricsEngines';
import { hasFile, loadGlb } from '@/testing/assets';
import { boxOf } from '@/testing/measure';
import { modelName } from '@/lib/modelName';
import { standUpright } from '@/lib/obj/standUpright';
import { BUILDABLE_BY_ID } from './buildables';
import {
  CEDRICS_BARS, CEDRICS_CAMP, CEDRICS_TOWER, COURT, DOME, JOHNS_STORES, LAID, LISTS_ON_A_FEAST_DAY, MADE, MODELS, SIEGE_CAMP, STALL_GOODS, guildHall, sizeOf,
  type ModelThing, type SetDown,
} from './dressing';
import { CAMP_ARMOURY, CAMP_FIRE, CAMP_PARTS } from './hideouts';
import { INTERIORS, WALLS_OUT } from './interiors';
import { INTERIOR_RESIDENTS, NPC_BY_ID } from './npcs';
import { COUNTER } from './workBuilds';
import { NPC_KING } from './world';

/** a thing where it stands: the rectangle it covers, turned (its own +x lies along (cos, -sin)), and from where to where up */
interface Stood { what: SetDown['what']; x: number; z: number; hx: number; hz: number; yaw: number; from: number; to: number }
const stand = ({ what, x, y = 0, z, yaw = 0 }: SetDown): Stood => {
  const [w, h, d] = sizeOf(what);
  return { what, x, z, hx: w / 2, hz: d / 2, yaw, from: y, to: y + h };
};
/** ...and the steps of the great throne one by one, for the lower ones have room for something too: three plates each, and each
 *  three studs narrower to either side and before it than the one it lies on */
const stands = (it: SetDown): Stood[] => {
  const s = stand(it);
  if (it.what !== 'greatDais') return [s];
  const step = 3 * 8 * UNIT, riser = (s.to - s.from) / 3;
  return [0, 1, 2].map((i) => ({ ...s, hx: s.hx - i * step, hz: s.hz - (i * step) / 2, z: s.z + (i * step) / 2, from: s.from + i * riser, to: s.from + (i + 1) * riser }));
};
/** somebody standing at a spot of the place, as wide as they are at the shoulders */
const somebody = (x: number, z: number, wide = 0.9): Stood => ({ what: 'bench', x, z, hx: wide / 2, hz: wide / 2, yaw: 0, from: 0, to: 1.75 });

const corners = ({ x, z, hx, hz, yaw }: Stood) => [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([u, v]) => (
  [x + u * Math.cos(yaw) + v * Math.sin(yaw), z - u * Math.sin(yaw) + v * Math.cos(yaw)]
));
/** how far two of them are in one another where they lie, at the least (metres; negative: how far apart they are) */
function deep(a: Stood, b: Stood): number {
  const [at, bt] = [corners(a), corners(b)];
  return Math.min(...[a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2].map((way) => {
    const along = ([x, z]: number[]) => x * Math.cos(way) - z * Math.sin(way), [p, q] = [at.map(along), bt.map(along)];
    return Math.min(Math.max(...p) - Math.min(...q), Math.max(...q) - Math.min(...p));
  }));
}
const NEAR = 0.011;
const clash = (a: Stood, b: Stood) => a.from < b.to - NEAR && b.from < a.to - NEAR && deep(a, b) > NEAR;
/** what of a list stands in something else of it */
const clashes = (list: readonly SetDown[]) => {
  const all = list.flatMap(stands);
  return all.flatMap((a, i) => all.slice(i + 1).filter((b) => clash(a, b)).map((b) => `${a.what} at ${a.x}, ${a.z} in ${b.what} at ${b.x}, ${b.z}`));
};
/** what of it hangs in the air: it stands neither on the ground (or on what is `under` all of it) nor on anything there */
const floating = (list: readonly SetDown[], under = 0) => {
  const all = list.flatMap(stands);
  return all.filter((a) => a.what !== 'crest' && a.from > 0 && a.from !== under && !all.some((b) => (
    Math.abs(b.to - a.from) < NEAR && deep(a, b) > 0.1
  ))).map(({ what, x, z }) => `${what} at ${x}, ${z}`);
};

const PLACES: Record<string, { list: readonly SetDown[]; under?: number }> = {
  'the court': { list: COURT },
  "John's stores": { list: JOHNS_STORES },
  "Cedric's camp": { list: CEDRICS_CAMP },
  'his camp with his engines round it': { list: [...CEDRICS_CAMP, ...CEDRICS_ENGINES.flatMap(({ x, z, of }) => of.map((thing) => ({ ...thing, x: x + thing.x, z: z + thing.z })))] },
  'his bars': { list: CEDRICS_BARS },
  'a guild hall': { list: guildHall('#ffffff') },
  // (a post counts here as wide as its head from the ground up, and would stand in the panels beside it; scenery.test.ts has them
  // end at their pillars)
  "Storm's ring": { list: DOME.filter(({ what }) => what !== 'ringWall') },
  'the lists on a feast day': { list: LISTS_ON_A_FEAST_DAY },
  "a siege's camp": { list: SIEGE_CAMP },
  'a market stall': { list: STALL_GOODS, under: COUNTER },
  "a hideout's armoury": { list: CAMP_ARMOURY },
  ...Object.fromEntries(CAMP_PARTS.map((p) => [`a hideout's ${p.id}`, { list: p.of }])),
  ...Object.fromEntries(Object.values(INTERIORS).map((def) => [def.name, { list: def.furniture }])),
};

describe('what stands about', () => {
  it('has a colour for every loose brick, which is yellow in its file: only the pennant has its own', () => {
    const yellow = Object.entries(LAID).filter(([, build]) => build().of.some(({ colour }) => !colour));
    expect(yellow.map(([what]) => what)).toEqual(['flag']);
  });

  it('has the room it takes to itself, and stands on something', () => {
    expect(Object.fromEntries(Object.entries(PLACES).map(([name, { list, under }]) => [name, [clashes(list), floating(list, under)]])))
      .toEqual(Object.fromEntries(Object.keys(PLACES).map((name) => [name, [[], []]])));
    expect(Object.values(PLACES).every(({ list }) => list.length > 0)).toBe(true);
  });

  for (const [name, thing] of Object.entries<ModelThing>(MODELS)) {
    const measured = thing.model.startsWith('/assets/props/') && hasFile(thing.model);
    it.skipIf(!measured)(`is as large as its file has it: ${name} (this machine only)`, async () => {
      const size = boxOf(standUpright(modelName(thing.model), await loadGlb(thing.model))).getSize(new THREE.Vector3());
      expect(size.toArray().map((v, i) => Math.abs(v - thing.size[i]) < 0.005), `${size.toArray()} against ${thing.size}`).toEqual([true, true, true]);
    });
  }
});

describe('the rooms', () => {
  it('have what stands in them between their walls and under their ceiling', () => {
    for (const def of Object.values(INTERIORS)) {
      for (const s of def.furniture.map(stand)) {
        if (s.what === 'barredDoor') continue; // (in the wall it closes)
        const [x, z] = [0, 1].map((k) => Math.max(...corners(s).map((c) => Math.abs(c[k]))));
        expect(x, `${s.what} in ${def.name}`).toBeLessThan(def.halfX + WALLS_OUT + NEAR);
        expect(z, `${s.what} in ${def.name}`).toBeLessThan(def.halfZ + WALLS_OUT + NEAR);
        // (a pillar goes up to it)
        expect(s.to, `${s.what} in ${def.name}`).toBeLessThan(def.height + (s.what === 'pillar' ? NEAR : 0));
        // what hangs, hangs on the wall
        if (s.what === 'crest') expect(def.halfZ + WALLS_OUT - z).toBeLessThan(0.05);
      }
    }
  });

  it('leave whoever keeps one of them room to stand', () => {
    for (const [type, { localX, localZ, npc }] of Object.entries(INTERIOR_RESIDENTS)) {
      const keeper = somebody(localX, localZ);
      expect(INTERIORS[type].furniture.map(stand).filter((s) => clash(s, keeper)).map((s) => s.what), npc.name).toEqual([]);
    }
  });
});

describe('a market stall', () => {
  it('has its wares on its counter, between its posts', () => {
    const [w, , d] = BUILDABLE_BY_ID.market_stall.size, STUD = 8 * UNIT;
    for (const s of STALL_GOODS.map(stand)) {
      const [x, z] = [0, 1].map((k) => corners(s).map((c) => c[k]));
      // (its posts are a stud thick, and its counter begins four studs from the back)
      expect(Math.max(...x.map(Math.abs)), s.what).toBeLessThan(w / 2 - STUD);
      expect(Math.min(...z), s.what).toBeGreaterThan(4 * STUD - d / 2 - 0.001);
      expect(Math.max(...z), s.what).toBeLessThan(d / 2 + 0.001);
    }
  });
});

describe('the camps and the court', () => {
  it('have Cedric’s siege tower clear of him, of his guards, and of where he makes his last stand', () => {
    const tower = stand(CEDRICS_TOWER);
    for (const [x, z] of [[0, 0], [0, 2.5], [3, 2], [-3, -2], [0, 1.5], [2, -1], [-2, -1.5]]) {
      expect(deep(tower, somebody(x, z)), `${x}, ${z}`).toBeLessThan(-0.5);
    }
    // and nothing else of his camp in anybody's way: he stands, his guards come and go
    const loose = CEDRICS_CAMP.filter((s) => s !== CEDRICS_TOWER).map(stand);
    for (const [x, z] of [[0, 0], [0, 2.5], [3, 2], [-3, -2]]) {
      expect(loose.filter((s) => clash(s, somebody(x, z))).map((s) => s.what), `${x}, ${z}`).toEqual([]);
    }
  });

  it('have his bars before him, higher than he is and wider, near enough to look through', () => {
    const bars = CEDRICS_BARS.map(stand), him = somebody(0, 2.5);
    expect(Math.max(...bars.map((b) => b.to))).toBeGreaterThan(2.3);
    expect([Math.min(...bars.map((b) => b.x - b.hx)), Math.max(...bars.map((b) => b.x + b.hx))]).toEqual([expect.closeTo(-1.4), expect.closeTo(1.4)]);
    for (const b of bars) {
      expect(b.z).toBeLessThan(him.z);
      expect(him.z - b.z).toBeLessThan(0.6);
    }
  });

  it('have the King and the Queen before their throne, and nothing on their feet', () => {
    const { queen } = NPC_BY_ID;
    for (const { x, z } of [NPC_KING, queen]) {
      const here = somebody(x - NPC_KING.x, z - NPC_KING.z);
      expect(COURT.map(stand).filter((s) => clash(s, here)).map((s) => s.what)).toEqual([]);
    }
    expect(COURT.find((s) => s.what === 'throne')!.y).toBe(MADE.dais[1]);
  });

  it('have the hideout’s stores and weapons clear of its fire and of its tents', () => {
    const all = CAMP_PARTS.flatMap(({ at: [x, z], of }) => of.map((s) => stand({ ...s, x: s.x + x, z: s.z + z })));
    const tents = all.filter(({ what }) => what === 'tent'), goods = [...CAMP_ARMOURY.map(stand), ...all.filter(({ what }) => what !== 'tent')];
    expect([tents.length, goods.length]).toEqual([3, 5]);
    for (const s of goods) expect([...tents, somebody(...CAMP_FIRE, 2)].map((o) => clash(o, s)), `${s.what}`).toEqual([false, false, false, false]);
  });
});
