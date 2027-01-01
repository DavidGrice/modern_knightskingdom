// Cedric's engines round his camp: they look at whoever comes, and nobody has to go round one to get to him, or into his castle.
import { afterEach, describe, expect, it } from 'vitest';
import { worldToOwn, wrapAngle } from '@/lib/math';
import { NORTH } from '../facing';
import { sceneryIn } from '../scenery';
import { within } from '../solidGeometry';
import { solidsIn } from '../solids';
import { useGameStore } from '../store/gameStore';
import { CASTLE_QUEST } from '../castleState';
import { CLAIM_RADIUS } from './buildables';
import { CASTLE_AT, CASTLES } from './castles';
import { CEDRICS_ENGINES } from './cedricsEngines';
import { MODELS } from './dressing';
import { lookOf } from './fronts';
import { QUESTS } from './quests';
import { fileOf } from './modelSizes';
import { modelShape } from './shapes';
import { CEDRIC_CAMP, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD } from './world';
import { placesIn, TEMPLATE_ARRIVAL_SPAWN, turnOf } from './worlds';
import { UNIT } from '@/lib/scale';

const found = () => useGameStore.setState({ completedQuests: [CEDRIC_REVEAL_QUEST], defeatedCedric: false });
afterEach(() => useGameStore.setState({ completedQuests: [], defeatedCedric: false }));

describe("Cedric's engines", () => {
  it('are all that the original gave him to go to war with, each looking the way he looks', () => {
    const types = { ram: 'oc6096-1', catapult: 'oc6096-4', stoneThrower: 'oc6096-3', cannon: 'oc6096b4', bladeCart: 'oc4807' } as const;
    const engines = CEDRICS_ENGINES.flatMap(({ of }) => of).filter(({ what }) => what in types);
    expect(engines.map(({ what }) => what).sort()).toEqual(Object.keys(types).sort());
    for (const { what, yaw = 0 } of engines) expect(wrapAngle(lookOf(types[what as keyof typeof types], yaw) - NORTH), what).toBeCloseTo(0, 9);
  });

  it('are there with his camp and not before, and turned as his world is', () => {
    const settings = () => sceneryIn(CEDRIC_WORLD).filter(({ of }) => of.some(({ what }) => what === 'ram'));
    expect(settings()).toEqual([]);
    found();
    expect(settings().map(({ yaw }) => yaw)).toEqual([turnOf(CEDRIC_WORLD)]);
  });

  it('are away while the story asks for his castle, and once it is somebody else’s', () => {
    const areThere = () => sceneryIn(CEDRIC_WORLD).some(({ of }) => of.some(({ what }) => what === 'ram')), { war } = useGameStore.getState();
    const before = QUESTS.slice(0, QUESTS.findIndex(({ id }) => id === CASTLE_QUEST)).map(({ id }) => id);
    useGameStore.setState({ completedQuests: before });
    expect(areThere()).toBe(false);
    useGameStore.setState({ completedQuests: [...before, CASTLE_QUEST], war: { ...war, castle: 3 } });
    expect(areThere()).toBe(false);
    useGameStore.setState({ alliance: 'cedric' });
    expect(areThere()).toBe(true);
    useGameStore.setState({ alliance: null, war });
  });

  it('leave the way free from where one arrives to him, the ground on which one fights him, and from there the way to his gate', () => {
    found();
    const all = solidsIn(CEDRIC_WORLD), start = TEMPLATE_ARRIVAL_SPAWN[CEDRIC_WORLD], gate = CASTLE_AT[CEDRIC_WORLD];
    // (where one arrives there is a signpost)
    for (let k = 0.2; k <= 1; k += 0.02) {
      const x = start.x + (CEDRIC_CAMP.x - start.x) * k, z = start.z + (CEDRIC_CAMP.z - start.z) * k;
      if (Math.hypot(x - CEDRIC_CAMP.x, z - CEDRIC_CAMP.z) > 8) expect(within(all, x, z, 3), `${k} of the way`).toEqual([]);
    }
    // (past him one goes by his horses; the rest of it is the drawbridge)
    for (let k = 0.2; k < 0.7; k += 0.02) {
      expect(within(all, CEDRIC_CAMP.x + (gate.x - CEDRIC_CAMP.x) * k, CEDRIC_CAMP.z + (gate.z - CEDRIC_CAMP.z) * k, 1.2), `${k} of the way to the gate`).toEqual([]);
    }
    const engines = CEDRICS_ENGINES.map(({ x, z }) => Math.hypot(x, z));
    expect(Math.min(...engines)).toBeGreaterThan(9);
  });

  it('stand clear of every place there, and of the plot that one may claim', () => {
    const before = new Set(solidsIn(CEDRIC_WORLD).map(({ x, z }) => `${x} ${z}`));
    found();
    const mine = solidsIn(CEDRIC_WORLD).filter(({ x, z }) => !before.has(`${x} ${z}`));
    for (const [name, spot] of Object.entries(placesIn(CEDRIC_WORLD))) {
      if (name !== 'cedric') expect(within(mine, spot.x, spot.z, name === 'plot' ? CLAIM_RADIUS : 2), name).toEqual([]);
    }
  });
});

describe('the bull', () => {
  /** how high what is under a spot of the castle is there */
  const castle = CASTLES[CEDRIC_WORLD as 'template-05'](true);
  const topAt = (x: number, z: number) => Math.max(...castle.filter(({ what, yaw = 0 }) => what in MODELS && what !== 'bullFlag' && yaw === 0).flatMap((thing) => (
    modelShape(fileOf(MODELS[thing.what as keyof typeof MODELS].model), UNIT, true).blocks
      .filter(([x0, , z0, x1, , z1]) => x - thing.x >= x0 && x - thing.x <= x1 && z - thing.z >= z0 && z - thing.z <= z1).map((block) => (thing.y ?? 0) + block[4])
  )));

  it('flies from three spots of his castle, each pole on stone, with nothing in the way of the flag', () => {
    const flags = castle.filter(({ what }) => what === 'bullFlag');
    expect(flags).toHaveLength(3);
    for (const { x, y = 0, z, yaw = 0 } of flags) {
      const own = (ahead: number) => worldToOwn({ x, z, turn: 0 }, x + ahead * Math.cos(yaw), z).u + x;
      expect(topAt(own(-1.325), z), `${x}`).toBeCloseTo(y, 1);
      for (let ahead = -0.6; ahead < 1.5; ahead += 0.2) expect(topAt(own(ahead), z), `${x} ${ahead}`).toBeLessThan(y + 1.5);
    }
  });

  it('is in his colors on every wall, and King Leo’s castle and Storm’s keep theirs', () => {
    expect(castle.filter(({ what }) => /^castle|Tower$/.test(what)).every(({ livery }) => livery === 'bull')).toBe(true);
    for (const world of ['template-01', 'template-06'] as const) expect(CASTLES[world](true).some(({ livery }) => livery)).toBe(false);
  });
});
