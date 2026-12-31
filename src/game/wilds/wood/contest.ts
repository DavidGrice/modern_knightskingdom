// The archers' contest in the Hollow Wood: ten marks among the old trees, that come up one after the other for whoever stands on the
// round floor in the middle.
import type { Contest } from '../contest';
import { PLATE, STUD } from '../helpers';
import { BRIDGES, DECK, OLD_TREES, STAND } from './plan';

/** on the trunk of a tree, so many metres over the hollow, on the side that is turned to the stand */
function onTrunk(nth: number, high: number): Contest['spots'][number] {
  const { x, z } = OLD_TREES[nth], far = Math.hypot(STAND.x - x, STAND.z - z), out = 6.4;
  return { x: (x + ((STAND.x - x) / far) * out) * STUD, y: high, z: (z + ((STAND.z - z) / far) * out) * STUD };
}
/** hung under the middle of a bridge */
function underBridge(nth: number): Contest['spots'][number] {
  const { along, x, z, long } = BRIDGES[nth], isX = along === 'x';
  return { x: (x + (isX ? long / 2 : 0)) * STUD, y: (DECK - 1) * PLATE - 1.1, z: (z + (isX ? 0 : long / 2)) * STUD };
}
export const ARCHERS: Contest = {
  id: 'archers', place: 'hollow-wood', how: 'shoot', title: "The archers' contest", marks: 'marks', seconds: 80,
  spots: [onTrunk(2, 5), onTrunk(3, 5), underBridge(1), onTrunk(0, 10.6), onTrunk(1, 5), underBridge(3), onTrunk(3, 10.6), underBridge(2), onTrunk(2, 10.6), underBridge(0)],
  first: { gold: 80, arrow: 24 }, again: { gold: 15, arrow: 8 },
};
/** how many arrows the master of it sees to that somebody has who begins, once a day */
export const QUIVER = 12;
