// What the player could act on just now, as the last frame has found it (holdToAct.ts): for whoever has to know what it is, and
// not only what is said of it. A leaf.
import type { Target } from './types';

export const found: { target: Target | null } = { target: null };
