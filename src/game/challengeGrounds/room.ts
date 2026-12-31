// Where there is room on a ground for one more thing to be set down: clear of the castle, the trees and all else that
// stands there.
import { roomFor, within } from '../solidGeometry';
import { solidsIn, standingSolids } from '../solids';

export const hasRoomAt = (ground: string) => (x: number, z: number, r: number): boolean => (
  roomFor(within(solidsIn(ground), x, z, r), standingSolids(ground), x, z, { r, low: 0.3, high: 2.6 })
);
