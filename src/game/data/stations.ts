// Where a guard of the homestead can be stationed up on something that the player has built, and what is written down for it. A leaf:
// what a save holds is sorted by it (buildingRecords.ts). Where they stand there is worked out in posts.ts.

/** the side of a piece that a post is on, for somebody who looks out from there: to the left of its middle, to the right, or
 *  wherever is best */
export type Side = -1 | 0 | 1;
/** The pieces of the homestead's that a guard can be posted on, and how many: the two towers of the Lion Gate have a post each. */
const MANNED: Readonly<Record<string, readonly Side[]>> = { tower: [0], lion_gate: [-1, 1] };
const SIDES = { left: -1, right: 1 } as const;

/** a post that somebody can be stationed at: what is written down for it (`Villager.stationId`), and on which side it is */
export interface Station { id: string; side: Side }
/** the stations on a placed piece: its own id is the one of a piece that has but one */
export const stationsOn = ({ id, type }: { id: string; type: string }): Station[] => (
  (MANNED[type] ?? []).map((side) => ({ id: side ? `${id}/${side < 0 ? 'left' : 'right'}` : id, side }))
);
/** ...and which piece a station is on */
export function stationAt(stationId: string): { building: string; side: Side } {
  const [building, side] = stationId.split('/');
  return { building, side: SIDES[side as keyof typeof SIDES] ?? 0 };
}
