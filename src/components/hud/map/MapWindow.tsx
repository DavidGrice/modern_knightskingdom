'use client';
// The window of the large map (key M): all of the land the player is at, and over it, in its corners, what it is called and the date,
// what the signs on it are, and the buttons to look from nearer or farther.
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { chartHere, type Chart } from '@/game/atlas/chart';
import { nameOfAll } from '@/game/atlas/names';
import { dateLabel } from '@/game/env';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { Land } from '@/lib/land';
import { pieceOf } from '@/lib/land';
import { useSkin } from '@/skins/Dressed';
import { Button } from '../../ui/kit';
import GameWindow, { useSmall } from '../GameWindow';
import { useReading } from '../useReading';
import { useRafPoll } from '../useRafPoll';
import { gaze, type Gaze } from './gaze';
import LargeMap from './LargeMap';
import { legendOf, lineOf, type Row } from './legend';
import { dotsToPixel, plainOf, watchSheets } from './sheets';
import { marksIn } from './stamps';

/** how often it is looked up what is on the map, and where that is by now (milliseconds) */
const LOOKS = 100;
/** how near it was looked at the last time (pixels to a metre), if it was */
let nearBefore: number | null = null;

function Cartouche() {
  const name = useGameStore((s) => nameOfAll(s.destination)), date = useGameStore((s) => dateLabel(s.dayCount, s.timeOfDay));
  return <p className="ui-cartouche"><b>{name}</b><span>{date}</span></p>;
}

const MEADOW: Land = { beyond: 'grass', patches: [], trees: [], ways: [], built: [] };
/** a sign is painted on a piece of the land so many points wide; and there are so many dots of the land to a metre for each to a pixel */
const ACROSS = 24, NEAR = 3;

/** a sign of the map as it is there, on a little of its land */
function Sign({ as }: { as: Row['as'] }) {
  const { map: style } = useSkin(), strong = useAppStore((s) => s.settings.strongContrast), own = useRef<HTMLCanvasElement>(null);
  const paint = useRef(() => {});
  useEffect(() => {
    const sheet = own.current!, watch = watchSheets([sheet], () => paint.current());
    paint.current = () => {
      const dots = dotsToPixel(), [wide] = watch.dotsOf(sheet, dots), g = sheet.getContext('2d');
      if (!wide || !g) return;
      sheet.width = sheet.height = wide;
      const worn = strong ? plainOf(sheet) : style, point = wide / ACROSS, scale = { dots: NEAR * dots, thin: point / 2 }, half = wide / scale.dots / 2;
      g.setTransform(scale.dots, 0, 0, scale.dots, wide / 2, wide / 2);
      worn.land(g, pieceOf(MEADOW, { minX: -half, maxX: half, minZ: -half, maxZ: half }), scale);
      g.setTransform(1, 0, 0, 1, 0, 0);
      const marks = marksIn(worn, point);
      if (as === 'you') marks.you(g, [wide / 2, wide / 2], 0);
      else marks.sign(g, wide / 2, wide / 2, as);
    };
    paint.current();
    return watch.rest;
  }, [style, strong, as]);
  return <canvas ref={own} aria-hidden="true" />;
}

/** so long the line of the scale is at the most (rem) */
const LONGEST = 7;

function Legend({ chart, look }: { chart: RefObject<Chart>; look: Gaze }) {
  const rows = useReading(() => legendOf(chart.current.marks)), near = useReading(() => look.near() ?? 0);
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, metres = lineOf(near / rem, LONGEST);
  return (
    <div className="ui-legend">
      <ul aria-label="What the signs mean">{rows.map(({ as, name }) => <li key={name}><Sign as={as} />{name}</li>)}</ul>
      {near > 0 && <p style={{ '--line': `${(metres * near) / rem}rem` } as CSSProperties}><svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0V8H100V0" /></svg>{metres} meters</p>}
    </div>
  );
}

function Looking({ look }: { look: Gaze }) {
  const [nearer, farther] = useReading(() => [look.canStep(1), look.canStep(-1)]);
  return (
    <div className="map-looks" role="group" aria-label="Look at it">
      <Button mark="plus" aria-label="From nearer" disabled={!nearer} onClick={() => look.step(1, performance.now())} />
      <Button mark="minus" aria-label="From farther" disabled={!farther} onClick={() => look.step(-1, performance.now())} />
      <Button mark="here" aria-label="Where you are" onClick={() => look.back(performance.now())} />
    </div>
  );
}

function Sheets() {
  const [look] = useState(() => gaze(nearBefore)), [first] = useState(() => chartHere(useGameStore.getState())), chart = useRef(first);
  const small = useSmall(), [isTold, tell] = useState(false);
  useRafPoll(LOOKS, () => { chart.current = chartHere(useGameStore.getState(), chart.current); });
  useEffect(() => () => { nearBefore = look.near(); }, [look]);
  return (
    <>
      <LargeMap chart={chart} gaze={look} />
      <Cartouche />
      <div className="map-told">
        {(!small || isTold) && <Legend chart={chart} look={look} />}
        {small && <Button mark="scroll" aria-expanded={isTold} onClick={() => tell(!isTold)}>Legend</Button>}
      </div>
      <Looking look={look} />
    </>
  );
}

export default function MapWindow() {
  return <GameWindow title="Map" className="game-still map-sheet"><Sheets /></GameWindow>;
}
