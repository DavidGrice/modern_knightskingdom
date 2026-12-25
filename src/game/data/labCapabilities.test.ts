import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// What the rig lab's chart says of a piece (public/assets/rigs/capabilities.json, which CI has not got: a few of its entries
// are given here as it has them), as the game asks it.
const straight = (over: object = {}) => ({ traits: { wall: { structureKind: 'wall_straight', wallRole: 'straight', canStandOn: true, canConnectAsWall: true, ...over } }, interaction: {} });
const CHARTED = {
  mc006: straight(), mc007: straight(),
  mc010: straight({ destructionPhase: 3, destructionPhaseCount: 3 }),
  mc009: straight({ destructionPhase: 2, destructionPhaseCount: 3 }),
  mc002: { traits: { wall: { structureKind: 'wall_corner', wallRole: 'corner', canStandOn: true, canConnectAsWall: true } }, interaction: {} },
  'oc6096-5': { traits: { wall: { structureKind: 'ladder', wallRole: 'prop', isLadder: true, canConnectAsWall: false } }, interaction: { canStandOn: true } },
  l248901: { traits: { explosive: { isExplosive: true, damagesWalls: true } }, interaction: { canStandOn: false } },
};
let lab: typeof import('./labCapabilities');

beforeEach(async () => {
  vi.stubGlobal('window', {});
  vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, json: () => Promise.resolve(structuredClone(CHARTED)) }));
  vi.resetModules();
  lab = await import('./labCapabilities');
  await vi.waitFor(() => { expect(lab.capOf('mc006')).not.toBeNull(); });
});
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe("the lab's chart", () => {
  it('has a straight wall break into the next form at two thirds and at one third of its strength, and never mend', () => {
    const forms = (wall: string) => [1, 0.67, 0.66, 0.34, 0.33, 0].map((left) => lab.labDamagedForm(wall, left));
    expect(forms('mc007')).toEqual([null, null, 'mc009', 'mc009', 'mc010', 'mc010']);
    expect(forms('mc009')).toEqual([null, null, null, null, 'mc010', 'mc010']);
    expect(forms('mc010')).toEqual([null, null, null, null, null, null]);
    for (const other of ['mc002', 'l248901', 'uncharted']) expect(forms(other)).toEqual([null, null, null, null, null, null]);
    expect(['mc006', 'mc009', 'mc010', 'uncharted'].map((wall) => lab.labIntactForm(wall))).toEqual([null, 'mc006', 'mc006', null]);
  });

  it('knows a corner, a ladder, a charge, and where one can stand', () => {
    const ids = ['mc007', 'mc002', 'oc6096-5', 'l248901', 'uncharted'];
    expect(ids.filter((id) => lab.labIsCorner(id))).toEqual(['mc002']);
    expect(ids.filter((id) => lab.labIsLadder(id))).toEqual(['oc6096-5']);
    expect(ids.filter((id) => lab.labIsExplosive(id))).toEqual(['l248901']);
    expect(ids.filter((id) => lab.labCanConnectAsWall(id))).toEqual(['mc007', 'mc002']);
    expect(ids.map((id) => lab.labCanStandOn(id))).toEqual([true, true, true, false, true]); // (what it says nothing of is stood on)
    expect(lab.labCanStandOn('uncharted', false)).toBe(false);
  });
});
