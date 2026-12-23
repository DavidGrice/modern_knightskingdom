import { expect, it } from 'vitest';

// G-16b · game/strongholdSiege.ts works out its storm hand-off from hideoutAssault.ts's STORM_RADIUS as it loads. While
// combat/playerDamage.ts imported the siege (to end it at a knock-out) that closed an import cycle — hideoutAssault →
// combat → playerDamage → strongholdSiege → hideoutAssault — and, hideoutAssault.ts loaded first, the hand-off came out
// NaN: a breach never handed on to its storm. A knock-out reaches the siege through knockOutHooks.ts now. This file, its
// module graph fresh, loads hideoutAssault.ts first, so that cycle closed again fails here.
it('the siege\'s storm hand-off is 50 m with hideoutAssault.ts loaded first: no import cycle back to the siege', async () => {
  const { STORM_RADIUS } = await import('./hideoutAssault');
  const { STORM_HANDOFF } = await import('./strongholdSiege');
  expect([STORM_HANDOFF, STORM_RADIUS - 10]).toEqual([50, 50]);
});
