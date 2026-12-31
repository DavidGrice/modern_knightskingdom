// The ways to Richard's six challenge grounds, which lie in no square of the realm: each is behind a gate of its own by the road from the
// homestead to his Tourney Grounds, now on the one side of it and now on the other. A leaf.
import { alongLine } from './lines';
import { routeBetween } from './routes';

/** how many metres from home each of them stands, by the road, and how far off the middle of that */
const AT = [300, 540, 700, 860, 1020, 1180], BESIDE = 13;
const road = routeBetween(null, 'template-02')!;

export interface ChallengeGate { /** the ground it leads to */ ground: string; no: number; x: number; z: number; /** as whoever comes to it from the road looks */ yaw: number }
export const CHALLENGE_GATES: readonly ChallengeGate[] = AT.map((metres, i) => {
  const { x, z, dx, dz } = alongLine(road, metres), side = i % 2 ? -1 : 1, [ox, oz] = [-dz * side, dx * side]; // (to the right of the road, or to its left)
  return { ground: `challenge-${i + 1}`, no: i + 1, x: x + ox * BESIDE, z: z + oz * BESIDE, yaw: Math.atan2(-ox, -oz) };
});
export const challengeGateOf = (ground: string | null): ChallengeGate | undefined => CHALLENGE_GATES.find((gate) => gate.ground === ground);
/** where whoever comes back out of one of them stands: before it, with the road ahead */
export const beforeGate = ({ x, z, yaw }: ChallengeGate): { x: number; z: number; yaw: number } => ({ x: x + Math.sin(yaw) * 3.2, z: z + Math.cos(yaw) * 3.2, yaw: yaw + Math.PI });

/** The gate by which the player has gone in to where they are now, if they have come by one: that is the way back out. Whoever has come
 *  by the travel map goes home. */
let cameBy: string | null = null;
export const comeBy = (ground: string | null): void => { cameBy = ground; };
export const cameByIt = (ground: string): boolean => cameBy === ground;
export const wayBack = (ground: string | null): ChallengeGate | undefined => (ground !== null && ground === cameBy ? challengeGateOf(ground) : undefined);
