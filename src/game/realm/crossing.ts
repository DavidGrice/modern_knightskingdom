// Going from one place of the realm to the next on one's own feet, or in the saddle: nothing is loaded and nobody is put anywhere
// else, but the player is in another place from that step on (GameState's `destination`), and whoever and whatever is with them
// has to be there as well. Each of those says here what it does then: the horse, Tam, the prisoner on the rope, a foe at their
// heels.
//
// A leaf: the store calls it (worldSlice.ts's comeTo), and those it calls may be anywhere.

const along = new Set<(to: string | null) => void>();
/** has `goes` called whenever the player has gone over an edge, with the place they are in now (null: the open country, or home) */
export function onCrossing(goes: (to: string | null) => void): void { along.add(goes); }
/** ...and has `goes` called whenever the player has been put down somewhere else in the realm, at the end of a journey: whoever goes with
 *  them on their own feet has to be there too */
const after = new Set<(at: Arrival) => void>();
export interface Arrival { readonly x: number; readonly z: number; /** where they look */ readonly yaw: number; readonly place: string | null }
export function onArrival(goes: (at: Arrival) => void): void { after.add(goes); }
export function arrived(at: Arrival): void { for (const goes of after) goes(at); }
export function crossed(to: string | null): void { for (const goes of along) goes(to); }
