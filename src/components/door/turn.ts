/** What the knight at the front door stands on: how far it is turned round (radians, to their left; any number of rounds).
 *  Turntable.tsx turns it, and Hero.tsx goes after it. (Not turntable.ts: an import names no extension, so beside
 *  Turntable.tsx that is the same name on a disk to which a capital is the same letter, and each is taken for the other:
 *  names.test.ts.) */
export const turntable = { turn: 0 };
