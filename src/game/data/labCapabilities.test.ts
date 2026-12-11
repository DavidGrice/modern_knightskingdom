import { afterEach, expect, it, vi } from 'vitest';

// G-13 · the lab's capabilities as the game reads them: public/assets/rigs/capabilities.json (which CI has not got:
// stood in for here by the entries this touches, as the lab charts them) with labCapabilities.ts's own overrides
// applied as it loads. Richard's Challenge IV mans the Field Cannon's mesh and the original's mobile trebuchet; the
// Wall Cannon, the same mesh at home, still fires where it stands.
const CHARTED = {
  c3_cannon: { kind: 'wall', traits: { wall: { isCannon: true, structureKind: 'stationary_cannon' } }, interaction: {} },
  oc6096b4: { kind: 'wall', traits: { wall: { isCannon: true, structureKind: 'stationary_cannon' } }, interaction: {} },
  oc6032: { kind: 'vehicle', traits: { vehicle: { canSeat: false, canDrive: true, canPush: true, siegeRole: 'vehicle' } }, interaction: {} },
};

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it('the Field Cannon\'s mesh and the mobile trebuchet are crewed standing; the trebuchet a catapult; the Wall Cannon not crewed', async () => {
  vi.stubGlobal('window', {});
  vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, json: () => Promise.resolve(structuredClone(CHARTED)) }));
  vi.resetModules();
  const lab = await import('./labCapabilities');
  for (let k = 0; k < 10; k++) await Promise.resolve();
  const read = (id: string) => [lab.labCanFire(id), lab.labCanOccupy(id), lab.labOccupyMode(id), lab.labSiegeRole(id)];
  expect(read('c3_cannon')).toEqual([true, true, 'standing', 'cannon']);
  expect(read('oc6032')).toEqual([true, true, 'standing', 'catapult']);
  expect(read('oc6096b4')).toEqual([true, false, 'standing', 'cannon']); // as before: fired where it stands
  expect(lab.capOf('oc6032')!.traits.vehicle!.canPush).toBe(false);
});
