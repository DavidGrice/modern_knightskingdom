// Where no tree of the open country stands: round whatever is set out there. A leaf.
import { CHALLENGE_GATES } from './challengeGates';

export const CLEARINGS: readonly { x: number; z: number; r: number }[] = CHALLENGE_GATES.map(({ x, z }) => ({ x, z, r: 16 }));
