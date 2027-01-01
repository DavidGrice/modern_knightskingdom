// The seats at the long tables at home, as the tables stand: where each is, from where one gets to it, and which of them somebody
// can sit down on at all. And those in the room of a house, the tavern's. Whose they are: supper.ts. Who is on one just now:
// tables.ts, and indoors.ts for those in a room.
import { memoLast } from '@/lib/memo';
import { BUILDABLE_BY_ID, spotOnPiece, standsAt } from './data/buildables';
import { TABLE_SEATS } from './data/farmBuilds';
import { INTERIORS, pocketFor } from './data/interiors';
import { HOME_X, HOME_Z } from './data/villagers';
import { yawTo } from './facing';
import { isRoomAt } from './fireside';
import { navMade, navOwnReachable } from './navgrid';
import { frameOf } from './playerPhysics/body';
import { roomFor } from './solidGeometry';
import { solidsBy, solidsIn, standingSolids } from './solids';
import { isBuilt, isHome, type PlacedBuilding } from './types';
import { waterworks } from './waterworks';

type Spot = { x: number; z: number };

/** a seat at a table as it stands: the middle of it, on the planks, the way one looks there, and where one stands before sitting
 *  down, behind the bench */
export interface Seat extends Spot { y: number; yaw: number; from: Spot }

const { r: AROUND, tall: TALL } = frameOf(false);
/** how far off the bench they stand there, besides the room they take up themselves (metres) */
const OFF_IT = 0.1;
/** ...and how far the bench is from the middle of the table, across it */
const BENCH = BUILDABLE_BY_ID.long_table.size[0] / 2;

function seatAt(at: ReturnType<typeof standsAt>, nth: number): Seat {
  const own = TABLE_SEATS[nth], seat = spotOnPiece(at, own);
  return { ...seat, yaw: yawTo(seat, spotOnPiece(at, { ...own, x: 0 })), from: spotOnPiece(at, { x: Math.sign(own.x) * (BENCH + (AROUND + OFF_IT) / at.scale), z: own.z }) };
}
export const seatOf = (table: PlacedBuilding, nth: number): Seat => seatAt(standsAt(table), nth);
/** ...and all of a table that is set down somewhere for a while */
export const seatsRound = (at: { x: number; y: number; z: number; turn: number }): Seat[] => TABLE_SEATS.map((_, nth) => seatAt({ ...at, scale: 1 }, nth));

const tablesIn = (type: string) => (INTERIORS[type]?.furniture ?? []).filter(({ what }) => what === 'longTable');
/** the seats in the room of a house, one table after the other */
export function seatsIn({ type, id }: PlacedBuilding): Seat[] {
  const room = pocketFor(type, id);
  return tablesIn(type).flatMap(({ x, z, yaw = 0 }) => seatsRound({ x: room.x + x, y: 0, z: room.z + z, turn: yaw }));
}
/** how many there are in a tavern */
export const SEATS_INSIDE = tablesIn('tavern').length * TABLE_SEATS.length;

/** the tables at home */
export const tablesAt = (buildings: readonly PlacedBuilding[]): PlacedBuilding[] => (
  buildings.filter((b) => b.type === 'long_table' && isBuilt(b) && isHome(b))
);

/** whether those who live at home can come to a spot there, from before their door */
export const isComeTo = ({ x, z }: Spot): boolean => navOwnReachable(HOME_X, HOME_Z, x, z);

const benchesBy = (x: number, z: number) => solidsBy(null, x, z).filter((s) => s.goneRound);
/** Every seat there that has room behind it to come to it by, one table after the other: none before a wall or at a ditch, nor back
 *  to back with the bench of another table; and none that no way leads to, out of a yard that is shut off. */
const withRoom = memoLast((buildings: readonly PlacedBuilding[], ..._around: unknown[]): { table: PlacedBuilding; nth: number }[] => (
  tablesAt(buildings).flatMap((table) => TABLE_SEATS.flatMap((_, nth) => {
    const { x, z } = seatOf(table, nth).from;
    return isRoomAt(null, x, z) && roomFor(benchesBy(x, z), [], x, z, { r: AROUND, low: 0, high: TALL })
      && isComeTo({ x, z }) ? [{ table, nth }] : [];
  }))
));
export const seatsAt = (buildings: readonly PlacedBuilding[]): ReturnType<typeof withRoom> => (
  withRoom(buildings, solidsIn(null), standingSolids(null), waterworks.rev, navMade())
);
