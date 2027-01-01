'use client';
// The window of the large map (key M): all of the land that the player is at.
import { useEffect, useRef, useState } from 'react';
import { chartHere } from '@/game/atlas/chart';
import { nameOfAll } from '@/game/atlas/names';
import { dateLabel } from '@/game/env';
import { inRealm } from '@/game/realm/plan';
import { useGameStore } from '@/game/store/gameStore';
import { calm } from '@/lib/calm';
import GameWindow from '../GameWindow';
import { useRafPoll } from '../useRafPoll';
import { gaze } from './gaze';
import MapSheet from './MapSheet';

/** how often it is looked up what is on the map, and where that is by now (milliseconds) */
const LOOKS = 100;
/** how near it was looked at the last time (pixels to a metre), if it was */
let nearBefore: number | null = null;

export default function MapWindow() {
  const [look] = useState(() => gaze(nearBefore, !calm())), [first] = useState(() => chartHere(useGameStore.getState())), chart = useRef(first);
  const name = useGameStore((s) => nameOfAll(s.destination)), date = useGameStore((s) => dateLabel(s.dayCount, s.timeOfDay));
  const travels = useGameStore((s) => !s.interior && inRealm(s.destination));
  useRafPoll(LOOKS, () => { chart.current = chartHere(useGameStore.getState(), chart.current); });
  useEffect(() => () => { nearBefore = look.near(); }, [look]);
  return <GameWindow title="Map" filled className="map-sheet"><MapSheet chart={chart} look={look} name={name} date={date} onTravel={travels ? () => useGameStore.getState().setPanel('travel') : undefined} /></GameWindow>;
}
