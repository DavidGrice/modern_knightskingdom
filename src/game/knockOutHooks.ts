// G-16b · the knock-out registration seam, store/sessionHooks.ts's pattern (CLN-04).
//
// A TRUE leaf: zero imports, so a module above combat — game/strongholdSiege.ts, which reads the enemy store and looses
// the engines — can have its part in a knock-out run by combat/playerDamage.ts without an edge back to it. That edge
// closed an import cycle (hideoutAssault → combat → playerDamage → strongholdSiege → hideoutAssault), and a value the
// siege works out at load along it came out NaN (strongholdSiege.cycle.test.ts).
//
// A hook runs at each knock-out, after the fight is called off and before the dawn he wakes to (dayRollover.ts's
// wakeAtDawn): what a knock-out ends is over by the time that dawn reads it. A module that has not loaded yet has
// nothing under way to end, so registration-at-module-scope is complete by construction.
const hooks: (() => void)[] = [];

export function onKnockOut(fn: () => void): void {
  hooks.push(fn);
}

export function runKnockOutHooks(): void {
  for (const fn of hooks) fn();
}
