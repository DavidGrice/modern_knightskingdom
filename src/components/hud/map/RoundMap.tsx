'use client';
// Where the player is: the round map with its compass and the hour, and the plate beside it that says the same in words.
import { useRef } from 'react';
import { marksHere } from '@/game/atlas/marks';
import { mapHere, type PlaceMap } from '@/game/atlas/atlas';
import { nameHere } from '@/game/atlas/names';
import { combatState } from '@/game/combat';
import { dateLabel, hourInTheSky } from '@/game/env';
import { playerState } from '@/game/playerState';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import { same } from '@/lib/same';
import { inLines } from '@/lib/words';
import type { HourOnRing } from '@/skins/skin';
import { useRafPoll } from '../useRafPoll';
import { useReading } from '../useReading';
import Dial from './Dial';
import { hasMoved, type RoundView } from './round';

/** how often it is looked up what is on the map, and where that is by now (milliseconds) */
const LOOKS = 100;

/** the light in the sky, for the ring; none is seen under a roof */
const hourHere = (st: GameState): HourOnRing => (st.interior !== null || st.destination === 'dungeon' ? null : hourInTheSky());

function Plate() {
  const name = useReading(() => nameHere(useGameStore.getState(), playerState), 250), date = useGameStore((s) => dateLabel(s.dayCount, s.timeOfDay));
  return <p className="ui-plate ui-place"><b>{inLines(name).join('\n')}</b><span>{date}</span></p>;
}

/** `rests`: nobody sees it just now, or the world stands still. */
export default function RoundMap({ rests }: { rests: boolean }) {
  const { mapTurns, mapReach } = useAppStore((s) => s.settings);
  /** what was found at the last look, and in which place */
  const known = useRef<{ in: readonly [destination: string | null, interior: string | null]; middle: PlaceMap['middle']; seen: Pick<RoundView, 'land' | 'reach' | 'marks' | 'hour'> } | null>(null);
  const look = (): void => {
    const st = useGameStore.getState(), { land, reach, middle } = mapHere(st, mapReach), { x, z } = middle ?? playerState;
    const was = known.current?.seen, marks = marksHere(st, { x, z, reach }), hour = hourHere(st);
    // (what says the same as before stays the very same thing, and for whoever stands still nothing is painted anew: Dial.tsx)
    const seen = { land, reach, marks: was && same(was.marks, marks) ? was.marks : marks, hour: was && !hasMoved(was.hour, hour) ? was.hour : hour };
    known.current = { in: [st.destination, st.interior], middle, seen };
  };
  useRafPoll(LOOKS, () => { if (!rests) look(); });
  // (where they are, and which way they look, is as it is in this very picture of the game; and the land is that of the place they are
  // in, so it is looked up at once when that is another. On the way, until they are set down there, the map stays as it is.)
  const view = (): RoundView | null => {
    if (rests || !known.current || playerState.pendingTeleport || combatState.teleportTo) return null;
    const { destination, interior } = useGameStore.getState();
    if (!same(known.current.in, [destination, interior])) look();
    const { x: youX, z: youZ, yaw } = playerState, { seen, middle } = known.current;
    return { ...seen, x: middle?.x ?? youX, z: middle?.z ?? youZ, youX, youZ, turn: mapTurns ? yaw : 0, looks: mapTurns ? 0 : -yaw };
  };
  return <div className="ui-where"><Plate /><Dial label="Map of the land around you, with the points of the compass and the time of day" view={view} /></div>;
}
