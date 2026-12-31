// Where somebody comes out who leaves the room of a building (data/interiors.ts), and where one goes in.
import { spotOnPiece, standsAt } from './data/buildables';
import { frontOf, halvesOf, lookOf } from './data/fronts';
import { INTERIORS } from './data/interiors';
import { NORTH } from './facing';
import { groundYIn } from './ground';
import { frameOf } from './playerPhysics/body';
import { ownToWorld } from '@/lib/math';
import { roomFor, type Solid } from './solidGeometry';
import type { PlacedBuilding } from './types';

/** how far from the building's wall they stand then (metres), and how near it whoever goes in is let in */
const CLEAR = 1, AT_THE_DOOR = 0.4;
/** the sides of a building by quarter turns from the one with its door, in the order they are tried */
const SIDES = [0, 1, 3, 2];

/** Before its door, looking away from it; and if something stands there, at the next side that has room. */
export function wayOut(b: PlacedBuilding, solids: readonly Solid[], clear = CLEAR): { x: number; z: number; yaw: number } {
  // (out of the keep one steps into its yard, for the gate is somewhere in the walls round that)
  if (b.type === 'keep') {
    const { x, y: _y, z, turn } = standsAt(b);
    return { ...ownToWorld({ x, z, turn }, 0, 6), yaw: NORTH + turn };
  }
  const at = standsAt(b), { r, step, tall } = frameOf(false), { along, across } = halvesOf(b.type), { door, behind } = INTERIORS[b.type];
  const ways = SIDES.map((quarters) => {
    const side = quarters * Math.PI / 2 + (behind ? Math.PI : 0), way = frontOf(b.type) + side, [dx, dz] = [Math.sin(way), Math.cos(way)];
    const far = quarters % 2 ? across : along, from = !quarters && door ? door : { x: dx * far, z: dz * far };
    const out = clear / at.scale, { x, z } = spotOnPiece(at, { x: from.x + dx * out, z: from.z + dz * out });
    return { x, z, yaw: lookOf(b.type, at.turn + side) };
  });
  const room = ({ x, z }: { x: number; z: number }): boolean => {
    const foot = groundYIn(b.world ?? null, x, z);
    return roomFor(solids, [], x, z, { r, low: foot + step, high: foot + tall });
  };
  return ways.find(room) ?? ways[0];
}

/** ...and right at that door, for whoever goes in */
export const wayIn = (b: PlacedBuilding, solids: readonly Solid[]): { x: number; z: number } => wayOut(b, solids, AT_THE_DOOR);
