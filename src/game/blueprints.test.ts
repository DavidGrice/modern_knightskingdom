// Blueprints: a patch of buildings captured and stamped again elsewhere (blueprints.ts, and the store's build tools).
import { beforeEach, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { useGameStore } from './store/gameStore';
import { buildUndo } from './store/storeCounters';
import { BUILDABLES, BUILDABLE_BY_ID, GRID, MAX_LAND_TIER, MAX_STACK_HEIGHT, STUD, heightOf } from './data/buildables';
import { STARTER_BLUEPRINTS } from './data/blueprints';
import { MAX_BLUEPRINT_PIECES, blueprintPitch } from './blueprints';
import type { Blueprint, CharacterConfig, ItemId, PlacedBuilding } from './types';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const notes = () => game().notifications.map((n) => n.text);
const ROTS = [0, 1, 2, 3] as const;
const EVERY_UNLOCK = [...new Set(BUILDABLES.map((b) => b.requiresUnlock).filter((u) => !!u))] as string[];

const at = (id: string, type: string, x: number, z: number, more: Partial<PlacedBuilding> = {}): PlacedBuilding =>
  ({ id, type, x, z, y: 0, rot: 0, built: 1, world: null, ...more });
/** which way a piece is drawn turned (Buildings.tsx) */
const facing = (b: { rot: number; yaw?: number }) => b.yaw ?? (b.rot * Math.PI) / 2;

/** a field with nothing growing on it, everything unlocked and paid for, and these buildings standing */
function stand(...buildings: PlacedBuilding[]) {
  game().newGame(HERO);
  useGameStore.setState({ buildings, nodes: [], landTier: MAX_LAND_TIER, unlocks: EVERY_UNLOCK });
  for (const item of ['stone', 'plank', 'iron_bar', 'wood', 'brick'] as ItemId[]) game().addItems({ [item]: 5000 }, 'grant');
}
/** the buildings there now captured about (x, z), and what a stamp at (sx, sz) then lays */
function captureAndStamp(x: number, z: number, sx: number, sz: number, rot: 0 | 1 | 2 | 3 = 0): PlacedBuilding[] {
  expect(game().captureBlueprint('test', x, z)).toBe(true);
  const before = game().buildings.length;
  expect(game().placeBlueprintAt(game().customBlueprints.at(-1)!.id, sx, sz, rot)).toBe(true);
  return game().buildings.slice(before);
}

beforeEach(() => stand());

describe('a patch captured and stamped elsewhere', () => {
  // a corner: the walls meeting at a tower, a door in one, and a barrel beside it, none of them placed symmetrically
  const corner = [
    at('tower', 'tower', 0, 0),
    at('wall', 'stonewall', 6, 0),
    at('other', 'stonewall', 0, 6, { rot: 1 }),
    at('door', 'door', 11, 0, { rot: 2 }),
    at('barrel', 'barrel', 3.5, 4.5),
  ];

  it('stands as it stood, whichever way it is turned: every piece where a turn of the whole patch takes it, facing as it did', () => {
    for (const rot of ROTS) {
      stand(...corner);
      const laid = captureAndStamp(4, 3, -16, -18, rot);
      expect(laid.map((b) => b.type).sort()).toEqual(corner.map((b) => b.type).sort());
      const tower = laid.find((b) => b.type === 'tower')!;
      const UP = new Vector3(0, 1, 0);
      for (const was of corner) {
        const want = new Vector3(was.x - corner[0].x, 0, was.z - corner[0].z).applyAxisAngle(UP, (rot * Math.PI) / 2);
        const now = laid.find((b) => b.type === was.type
          && Math.hypot(b.x - tower.x - want.x, b.z - tower.z - want.z) < 0.01);
        expect(now, `${was.id} turned ${rot}`).toBeDefined();
        expect(((facing(now!) - facing(was)) / (Math.PI / 2) + 4) % 4, `${was.id} turned ${rot}`).toBeCloseTo(rot, 6);
        // a site to raise, on the ground
        expect([now!.built, now!.y, now!.world]).toEqual([0, 0, null]);
      }
    }
  });

  it('stays on the lattice it was built on, structures and bricks alike', () => {
    const offLattice = (v: number, size: number, pitch: number) => {
      const cells = (v - size / 2) / pitch;
      return Math.abs(cells - Math.round(cells)) * pitch;
    };
    // three pieces whose middle is no point of the lattice
    stand(at('a', 'stonewall', 4, 1.4), at('b', 'tower', 10, 2), at('c', 'palisade', 14, 0.25));
    expect(blueprintPitch(game().buildings)).toBe(GRID);
    for (const b of captureAndStamp(8, 1, -20, -20)) expect(offLattice(b.x, BUILDABLE_BY_ID[b.type].size[0], GRID), b.type).toBeLessThan(0.002);
    // bricks alone: on the studs, wherever the stamp is
    const brick = 'gen_26_l300300';
    const half = BUILDABLE_BY_ID[brick].size[0] / 2;
    stand(at('d', brick, 10 * STUD + half, half), at('e', brick, 12 * STUD + half, half), at('f', brick, 13 * STUD + half, 2 * STUD + half));
    expect(blueprintPitch(game().buildings)).toBe(STUD);
    for (const b of captureAndStamp(4, 0, -31 * STUD, 17 * STUD)) {
      expect(offLattice(b.x, 2 * half, STUD)).toBeLessThan(0.002);
      expect(offLattice(b.z, 2 * half, STUD)).toBeLessThan(0.002);
    }
  });

  it('is stacked as it was: each piece on the one under it, laid from the bottom up', () => {
    const wall = heightOf('stonewall');
    // listed top first: a lower piece moved and set down again goes to the end of the list
    stand(
      at('top', 'barrel', 5, 0, { y: wall + heightOf('palisade') }),
      at('mid', 'palisade', 4, 0, { y: wall }),
      at('foot', 'stonewall', 4, 0),
    );
    const laid = captureAndStamp(4, 0, -20, -20, 1);
    expect(laid.map((b) => [b.type, b.y])).toEqual([['stonewall', 0], ['palisade', wall], ['barrel', wall + heightOf('palisade')]]);
    // captured where only the upper two stand, it comes to rest on the wall it is stamped over
    stand(at('up', 'barrel', 0, 0, { y: 9 }), at('wall', 'stonewall', 30, 0));
    expect(captureAndStamp(0, 0, 30, 0).map((b) => b.y)).toEqual([wall]);
  });

  it('one captured before blueprints kept the order is stacked all the same, in the order it was built', () => {
    const old: Blueprint = { id: 'bp90', name: 'old', pieces: [
      { type: 'stonewall', dx: 0, dz: 0, rot: 0 }, { type: 'palisade', dx: 0, dz: 0, rot: 0 }, { type: 'palisade', dx: 0, dz: 0, rot: 0 },
    ] };
    useGameStore.setState({ customBlueprints: [old] });
    expect(game().placeBlueprintAt('bp90', -20, -20, 0)).toBe(true);
    expect(game().buildings.map((b) => b.y)).toEqual([0, heightOf('stonewall'), heightOf('stonewall') + heightOf('palisade')]);
  });

  it('keeps the freeform turn and size of each piece, turned with the rest', () => {
    stand(at('a', 'barrel', 1, 0, { rot: 1, yaw: 1.2, scale: 1.5 }), at('b', 'barrel', 5, 0));
    const [a, b] = captureAndStamp(3, 0, -20, -20, 1);
    expect([a.yaw, a.scale, a.rot]).toEqual([1.2 + Math.PI / 2, 1.5, 2]);
    // and a piece set down on the grid carries neither
    expect(['yaw' in b, 'scale' in b, b.rot]).toEqual([false, false, 1]);
  });

  it('holds each piece as it was placed, not as the blows on it have left it', () => {
    stand(at('a', 'mc010', 0, 0, { baseType: 'mc006', built: 0, ruin: true }), at('b', 'mc009', 10, 0, { baseType: 'mc006' }));
    useGameStore.setState({ buildingHp: { b: 3 } });
    expect(captureAndStamp(5, 0, -20, -20).map((b) => [b.type, b.ruin, b.baseType])).toEqual([['mc006', undefined, undefined], ['mc006', undefined, undefined]]);
  });
});

describe('what a blueprint leaves out', () => {
  it("the castle's foundation, which is founded and not laid — and one caught by an older capture is passed over", () => {
    stand(at('keep', 'keep', 0, 0), at('barrel', 'barrel', 8.5, 0));
    game().captureBlueprint('by the keep', 4, 0);
    expect(game().customBlueprints.at(-1)!.pieces.map((p) => p.type)).toEqual(['barrel']);
    const old: Blueprint = { id: 'bp90', name: 'old', pieces: [
      { type: 'keep', dx: 0, dz: 0, rot: 0 }, { type: 'barrel', dx: 9, dz: 0, rot: 0 }, { type: 'no_such_piece', dx: 1, dz: 1, rot: 0 },
    ] };
    stand();
    useGameStore.setState({ customBlueprints: [old, { ...old, id: 'bp91', pieces: [old.pieces[0]] }] });
    expect(game().placeBlueprintAt('bp90', -20, -20, 0)).toBe(true);
    expect(game().buildings.map((b) => b.type)).toEqual(['barrel']);
    expect(game().keep).toBeNull();
    // (nor is a part of a set laid that is offered no more, though it stands on as it was)
    stand(at('old part', 'gen_oc6098b2', 0, 0), at('barrel', 'barrel', 8.5, 0));
    game().captureBlueprint('by the old part', 4, 0);
    expect(game().customBlueprints.at(-1)!.pieces.map((p) => p.type)).toEqual(['barrel']);
    game().pickupBuilding('old part');
    expect(game().finishMove(-16.1, 0, 0)).toBe(true);
    game().removeBuilding('old part');
    expect(game().buildings.map((b) => b.id)).toEqual(['barrel']);
    stand();
    useGameStore.setState({ customBlueprints: [old, { ...old, id: 'bp91', pieces: [old.pieces[0], { type: 'gen_oc6098b2', dx: 0, dz: 0, rot: 0 }] }] });
    // and one of nothing else lays nothing
    expect(game().evalBlueprintPlacement('bp91', 20, 20, 0)).toEqual({ pieces: [], valid: false, cost: {} });
  });

  it('a charge mounted on a wall, which the wall\'s own menu mounts; one laid on the ground it takes', () => {
    stand(at('wall', 'stonewall', 0, 0), at('ground', 'l394101', 8, 0));
    game().mountCharge('wall', 'l394101');
    expect(game().buildings.filter((b) => b.type === 'l394101').map((b) => b.y)).toEqual([0, heightOf('stonewall')]);
    game().captureBlueprint('charged', 3, 0);
    expect(game().customBlueprints.at(-1)!.pieces.map((p) => p.type).sort()).toEqual(['l394101', 'stonewall']);
  });

  it('nothing near, or more than it can hold: it says so, and captures none', () => {
    expect(game().captureBlueprint('x', 0, 0)).toBe(false);
    expect(notes().at(-1)).toMatch(/There is nothing close enough to save as a blueprint/);
    stand(...Array.from({ length: MAX_BLUEPRINT_PIECES + 1 }, (_, i) => at(`b${i}`, 'barrel', (i % 9) - 4, Math.floor(i / 9) - 4)));
    expect(game().captureBlueprint('x', 0, 0)).toBe(false);
    expect(notes().at(-1)).toContain(`There are ${MAX_BLUEPRINT_PIECES + 1} pieces here, and a blueprint holds ${MAX_BLUEPRINT_PIECES} at most`);
    expect(game().customBlueprints).toEqual([]);
    useGameStore.setState({ buildings: game().buildings.slice(1) });
    expect(game().captureBlueprint('x', 0, 0)).toBe(true);
  });
});

describe('a stamp', () => {
  it('of any starter can be laid whole on open ground, turned any way', () => {
    for (const { id, pieces } of STARTER_BLUEPRINTS) for (const rot of ROTS) {
      stand();
      game().addItems({ flowers: 10 }, 'grant');
      expect([id, rot, game().evalBlueprintPlacement(id, -12, -12, rot).pieces.filter((p) => !p.valid || p.y).map((p) => p.type)]).toEqual([id, rot, []]);
      expect(game().placeBlueprintAt(id, -12, -12, rot)).toBe(true);
      expect(game().buildings).toHaveLength(pieces.length);
    }
  });

  it('is refused whole where one of its pieces cannot stand, or is not unlocked, and costs what all of them cost', () => {
    const [gatehouse] = STARTER_BLUEPRINTS;
    const ev = () => game().evalBlueprintPlacement(gatehouse.id, 0, 0, 0);
    expect(ev().cost).toEqual({ stone: 4 + 10 * 4, iron_bar: 1, plank: 4 });
    expect(ev().valid).toBe(true);
    useGameStore.setState({ buildings: [at('in the way', 'campfire', -12, 0)] });
    expect([ev().valid, ev().pieces.filter((p) => !p.valid).map((p) => p.type)]).toEqual([false, ['tower']]);
    expect(game().placeBlueprintAt(gatehouse.id, 0, 0, 0)).toBe(false);
    useGameStore.setState({ buildings: [], unlocks: EVERY_UNLOCK.filter((u) => u !== BUILDABLE_BY_ID.gate.requiresUnlock) });
    expect(ev().pieces.filter((p) => !p.valid).map((p) => p.type)).toContain('gate');
    expect(game().placeBlueprintAt(gatehouse.id, 0, 0, 0)).toBe(false);
    expect(game().buildings).toEqual([]);
  });

  it('is one undo, however many pieces it laid, and gives every material back', () => {
    const stores = { ...game().inventory };
    expect(game().placeBuilding('campfire', 20, -20, 0)).toBe(true);
    const afterFire = { ...game().inventory };
    expect(game().placeBlueprintAt('bp_gatehouse', 0, 0, 0)).toBe(true);
    expect(buildUndo.placeHistory.map((g) => g.length)).toEqual([1, 5]);
    game().undoLast();
    expect(game().buildings.map((b) => b.type)).toEqual(['campfire']);
    expect(game().inventory).toEqual(afterFire);
    expect(notes().at(-1)).toBe('The last 5 pieces are gone again. You got their materials back.');
    game().undoLast();
    expect(game().inventory).toEqual(stores);
    expect(notes().at(-1)).toBe('The Campfire is gone again. You got its materials back.');
  });

  it('deleted while it is chosen, it is let go of', () => {
    stand(at('a', 'barrel', 0, 0));
    game().captureBlueprint('a', 0, 0);
    game().captureBlueprint('b', 0, 0);
    const [a, b] = game().customBlueprints;
    game().setBlueprintSelection(a.id);
    game().deleteBlueprint(b.id);
    expect(game().blueprintSelection).toBe(a.id);
    game().deleteBlueprint(a.id);
    expect([game().blueprintSelection, game().customBlueprints]).toEqual([null, []]);
  });
});

describe('where a piece would stand (evalPlacement)', () => {
  it('is on the ground for one taller than any stack may be, and never on top of another', () => {
    // the tallest there is, and one that goes on a wall as well as on the ground
    expect(heightOf('oc6098b3')).toBeGreaterThan(MAX_STACK_HEIGHT);
    expect(game().evalPlacement('oc6098b3', 0, 0, 0)).toEqual({ y: 0, valid: true });
    const tall = 'gen_oc6098-2', wall = heightOf('mc005');
    expect([heightOf(tall) > MAX_STACK_HEIGHT, game().evalPlacement(tall, 0, 0, 0)]).toEqual([true, { y: 0, valid: true }]);
    stand(at('low', 'mc005', 0, 0));
    expect(game().evalPlacement(tall, 0, 0, 0)).toEqual({ y: wall, valid: false });
    // what comes to just under it goes on
    expect(wall + heightOf('oc6098-3')).toBeLessThan(MAX_STACK_HEIGHT);
    expect(game().evalPlacement('oc6098-3', 0, 0, 0)).toEqual({ y: wall, valid: true });
  });

  it('is told whether or not it can: on the ground there, or on top of what it would rest on', () => {
    const wall = heightOf('stonewall');
    // three high is past the tallest stack
    stand(at('one', 'stonewall', 0, 0), at('two', 'stonewall', 0, 0, { y: wall }));
    expect(game().evalPlacement('stonewall', 0, 0, 0)).toEqual({ y: 2 * wall, valid: false });
    // out of bounds at a claimed plot, whose ground is far above the homestead's
    game().claimWorld('template-02', 1300, 1000, 21);
    useGameStore.setState({ destination: 'template-02' });
    expect(game().evalPlacement('campfire', 1300, 1000, 0)).toEqual({ y: 21, valid: true });
    expect(game().evalPlacement('campfire', 1330, 1000, 0)).toEqual({ y: 21, valid: false });
    expect(game().evalPlacement('keep', 1300, 1000, 0)).toEqual({ y: 21, valid: false });
  });
});
