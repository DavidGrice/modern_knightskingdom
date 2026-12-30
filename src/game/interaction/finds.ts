// What somebody has been sent out for by an errand (data/finds.ts), as they stand before it: a banner to take down, a rose in a
// floor to draw.
import { roseIn } from '../brickwork/floors';
import { BANNER_AT, FINDS, looksFor, type FindId } from '../data/finds';
import { CEDRIC_GROUND } from '../data/world';
import { dungeonState } from '../dungeon';
import type { GameState } from '../store/gameStore';
import type { Target } from './types';

type Out = Pick<GameState, 'sideQuest' | 'completedSideQuests' | 'destination'>;
const offer = (id: FindId, more?: Partial<Target>): Target => ({ id, kind: 'find', duration: FINDS[id].hold, actionable: true, label: FINDS[id].label, ...more });

/** the banner, for whoever looks at it: its pole at the height of a chest */
export function bannerToTake(st: Out): { x: number; y: number; z: number; t: Target }[] {
  return st.destination === BANNER_AT.world && looksFor('cedricsBanner', st) ? [{ x: BANNER_AT.x, y: CEDRIC_GROUND + 1.3, z: BANNER_AT.z, t: offer('cedricsBanner') }] : [];
}

/** the rose, for whoever stands on it, wherever they look */
export function roseToDraw(st: Out, x: number, z: number): Target | null {
  if (st.destination !== 'dungeon' || !looksFor('sunkenRose', st)) return null;
  const room = dungeonState.layout?.rooms.find(({ isBoss }) => isBoss);
  if (!room || Math.hypot(room.cx - x, room.cz - z) > roseIn(room)) return null;
  return offer('sunkenRose', room.cleared ? {} : { actionable: false, label: 'Defeat the guardian first' });
}
