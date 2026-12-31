'use client';
// The large map with all that lies over it: what the place is called and the date, what the signs on it are, how long a line on it is,
// and the buttons to look from nearer or farther.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { Chart } from '@/game/atlas/chart';
import { useAppStore } from '@/game/store/appStore';
import { pieceOf, type Land } from '@/lib/land';
import type { MapSign } from '@/lib/mapMarks';
import type { MarkName } from '@/lib/marks';
import { useSkin } from '@/skins/Dressed';
import { Button } from '../../ui/kit';
import { useSmall } from '../GameWindow';
import { useReading } from '../useReading';
import type { Gaze } from './gaze';
import LargeMap from './LargeMap';
import { legendOf, lineOf, type Row } from './legend';
import { dotsToPixel, plainOf, watchSheets } from './sheets';
import { marksIn } from './stamps';

const MEADOW: Land = { beyond: 'grass', patches: [], trees: [], ways: [], built: [] };
/** a sign is painted on a piece of the land so many points wide; and there are so many dots of the land to a metre for each to a pixel */
const ACROSS = 24, NEAR = 3;

/** a sign of the map as it is there, on a little of its land */
function Sign({ as }: { as: Row['as'] }) {
  const { map: style } = useSkin(), strong = useAppStore((s) => s.settings.strongContrast), own = useRef<HTMLCanvasElement>(null);
  const paint = useRef(() => {});
  const isFound = typeof as === 'object', what: string = isFound ? as.find : as; // (its name: the row it is told by is another each time)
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
      if (what === 'you') marks.you(g, [wide / 2, wide / 2], 0);
      else marks.sign(g, wide / 2, wide / 2, isFound ? { find: what as MarkName } : (what as Exclude<MapSign, 'you'>));
    };
    paint.current();
    return watch.rest;
  }, [style, strong, what, isFound]);
  return <canvas ref={own} aria-hidden="true" />;
}

/** so long the line of the scale is at the most (rem) */
const LONGEST = 7;

function Legend({ chart, look }: { chart: RefObject<Chart>; look: Gaze }) {
  const rows = useReading(() => legendOf(chart.current.marks)), near = useReading(() => look.near() ?? 0);
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, metres = lineOf(near / rem, LONGEST);
  return (
    <div className="ui-legend">
      <ul aria-label="What the signs mean" tabIndex={0}>{rows.map(({ as, name }) => <li key={name}><Sign as={as} />{name}</li>)}</ul>
      {near > 0 && (
        <p style={{ '--long': `${(metres * near) / rem}rem` } as CSSProperties}>
          <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0V8H100V0" /></svg>{metres} meters
        </p>
      )}
    </div>
  );
}

function Looking({ look }: { look: Gaze }) {
  const [nearer, farther] = useReading(() => [look.canStep(1), look.canStep(-1)]), box = useRef<HTMLDivElement>(null);
  // (whoever has come to the last step with the keyboard is on the button that leads back, for one that does nothing any more loses it)
  useLayoutEffect(() => { if (box.current!.querySelector(':focus:disabled')) box.current!.querySelector<HTMLElement>('button:not(:disabled)')!.focus(); }, [nearer, farther]);
  return (
    <div ref={box} className="map-looks" role="group" aria-label="Look at it">
      <Button mark="plus" aria-label="From nearer" disabled={!nearer} onClick={() => look.step(1, performance.now())} />
      <Button mark="minus" aria-label="From farther" disabled={!farther} onClick={() => look.step(-1, performance.now())} />
      <Button mark="here" aria-label="Where you are" onClick={() => look.back(performance.now())} />
    </div>
  );
}

/** `chart`: what is on it, looked at anew at every picture; `look`: where on it one looks; `name` and `date`: what stands over it; `onTravel` opens the map of the whole
 *  realm, where there is a way from here to somewhere else */
export default function MapSheet({ chart, look, name, date, onTravel }: { chart: RefObject<Chart>; look: Gaze; name: string; date: string; onTravel?: () => void }) {
  const small = useSmall(), [isTold, tell] = useState(false);
  return (
    <>
      <LargeMap chart={chart} gaze={look} />
      <div className="map-told">
        <p className="ui-cartouche"><b>{name}</b><span>{date}</span></p>
        <div className="map-key">
          {onTravel && <Button mark="horse" onClick={onTravel}>Travel</Button>}
          {(!small || isTold) && <Legend chart={chart} look={look} />}
          {small && <Button mark="scroll" aria-expanded={isTold} onClick={() => tell(!isTold)}>Legend</Button>}
        </div>
      </div>
      <Looking look={look} />
    </>
  );
}
