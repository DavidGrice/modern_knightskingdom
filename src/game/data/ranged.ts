// What the player's crossbow and longbow do to whom they hit, and how long it is from one shot to the next (seconds). A bolt
// is made and spent, out of a slow weapon, so that it hits much harder than a swing of a sword (3): one drops a skeleton, two
// a bandit. An arrow does less than that when it is let go at once, and with the bow at full draw more than anything else in
// the game, for it takes standing still.
export const RANGED = {
  crossbow: { snap: 7, dmg: 7, cd: 1.1 },
  longbow: { snap: 6, dmg: 16, cd: 1.3 },
} as const;
