'use client';
// The large map on the page: the land in one sheet, what is marked on it in another, and between them its names. Where one looks on it
// is `gaze`'s to say, which hands, keys and sticks move; what is there, `chart`'s. Painted anew is only what is another than it was.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Chart } from '@/game/atlas/chart';
import { useAppStore } from '@/game/store/appStore';
import type { MapMark, MapName } from '@/lib/mapMarks';
import { memoLast } from '@/lib/memo';
import { same } from '@/lib/same';
import { useSkin } from '@/skins/Dressed';
import type { MapStyle } from '@/skins/skin';
import { useGrasp, type Place } from '../shared/useGrasp';
import { useSteering } from '../shared/useSteering';
import { useRafPoll } from '../useRafPoll';
import type { Gaze } from './gaze';
import { labels } from './labels';
import { largeMap } from './large';
import type { Look, Table } from './look';
import { dotsToPixel, plainOf, watchSheets } from './sheets';
import { wholeDots } from './squares';

/** A point of the marks (skins/skin.ts, `MapStyle`) is so many pixels, where a rem is 16 of them; and the finest line of the land is
 *  so much of a point. */
const POINT = 1.25, LINE = 0.5;
/** so far a pin reaches from its middle (points) */
const PIN = 11;
/** so many dots are painted at the most, and so many where every picture has to be cheap: on a sheet of more than that every other one */
const MOST = 9e6, SPARING = 2.5e6;

/** (what has been painted is there still when the map is opened again) */
const painterOf = memoLast((style: MapStyle, thin: number, point: number) => largeMap(style, thin, point));

/** what no name is to lie on: the pins, and whoever looks at the map */
const pinsIn = (marks: readonly MapMark[], { x, z }: Chart['you']): { x: number; z: number }[] => [
  { x, z }, ...marks.flatMap(({ x: px, z: pz, as }) => (typeof as === 'object' && 'pin' in as ? [{ x: px, z: pz }] : [])),
];

export default function LargeMap({ chart, gaze }: { chart: RefObject<Chart>; gaze: Gaze }) {
  const { map: style } = useSkin(), strong = useAppStore((s) => s.settings.strongContrast), sparing = useAppStore((s) => s.settings.graphicsQuality === 'performance');
  const own = useRef<HTMLDivElement>(null), ground = useRef<HTMLCanvasElement>(null), above = useRef<HTMLCanvasElement>(null), list = useRef<HTMLUListElement>(null);
  const [names, setNames] = useState<readonly MapName[]>(chart.current.names), listed = useRef(names);
  useLayoutEffect(() => { listed.current = names; }, [names]);
  const fit = useRef(() => {});
  /** the sheet as it is laid out, and what paints on it; what is painted by now, and whether there is more of that to come */
  const on = useRef<{ size: Omit<Table, 'land'>; dots: number; paint: ReturnType<typeof largeMap>; pin: number } | null>(null);
  const done = useRef<Partial<Chart> & { look?: Look; rests?: number; more?: boolean }>({});
  const written = useRef<ReturnType<typeof labels> | null>(null), pins = useRef<{ x: number; z: number }[]>([]);
  const [tableOf] = useState(() => memoLast((size: Omit<Table, 'land'>, land: Table['land']): Table => ({ ...size, land })));

  // (not before the page is laid out and dressed: how large it is, and the colors of stronger contrast, are read off it)
  useEffect(() => {
    const sheets = [ground.current!, above.current!] as const, watch = watchSheets(sheets, () => fit.current());
    on.current = null;
    fit.current = () => {
      const dots = dotsToPixel(), [wide, high] = watch.dotsOf(sheets[0], dots);
      let part = 1;
      while ((wide * high) / part ** 2 > (sparing ? SPARING : MOST)) part *= 2;
      const size = { wide: Math.ceil(wide / part), high: Math.ceil(high / part), pixel: dots / part };
      if (!wide || !high || same(size, on.current?.size)) return;
      for (const sheet of sheets) [sheet.width, sheet.height] = [size.wide, size.high];
      const point = ((parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16) * POINT;
      on.current = { size, dots, pin: PIN * point, paint: painterOf(strong ? plainOf(sheets[0]) : style, LINE * point * size.pixel, point * size.pixel) };
      done.current = {};
      written.current!.measureAnew();
    };
    written.current ??= labels(list.current!);
    fit.current();
    const others = () => written.current!.measureAnew(); // (a typeface may come later than the first words in it)
    document.fonts?.addEventListener('loadingdone', others);
    return () => { watch.rest(); on.current?.paint.tidy(); document.fonts?.removeEventListener('loadingdone', others); };
  }, [style, strong, sparing]);

  const dotsOf = ({ left, top }: Place): Place => { const { pixel } = on.current?.size ?? { pixel: 1 }; return { left: left * pixel, top: top * pixel }; };
  const now = (): number => performance.now();
  const drag = (by: Place): void => { if (on.current) gaze.drag(dotsOf(by), now()); };
  useGrasp(own, {
    drag, rest: () => gaze.rest(now()),
    spread: (times, at) => { if (on.current) gaze.spread(times, dotsOf(at), now()); },
    step: (by, at) => gaze.step(by, now(), dotsOf(at)),
  });
  useSteering({ drag, step: (by) => gaze.step(by, now()) });

  useRafPoll(0, () => {
    if (on.current && on.current.dots !== dotsToPixel()) fit.current(); // (the window has gone to another screen)
    const g = ground.current?.getContext('2d'), over = above.current?.getContext('2d');
    if (!on.current || !g || !over) return;
    const { size, paint, pin } = on.current, { land, whole, marks, you } = chart.current, table = tableOf(size, whole), was = done.current;
    gaze.lay(table, wholeDots, you);
    const look = gaze.look(now()), rests = gaze.rests(), isStill = same(was.look, look);
    const more = !isStill || was.more || was.land !== land || was.rests !== rests ? paint.paintLand(g, land, look, rests) : false;
    if (!isStill || was.marks !== marks || was.you !== you) paint.paintMarks(over, look, marks, you);
    if (was.marks !== marks || was.you !== you) {
      const all = pinsIn(marks, you);
      if (!same(pins.current, all)) pins.current = all;
    }
    if (chart.current.names !== names) setNames(chart.current.names); // (and they are placed as soon as they are on the page)
    written.current!.place(listed.current, pins.current, pin, look, rests, table);
    done.current = { land, marks, you, look, rests, more };
  });
  return (
    <div ref={own} className="ui-chart">
      <canvas ref={ground} aria-hidden="true" />
      <ul ref={list} aria-label="What there is on the map">{/* (each out of sight until labels.ts has a place for it) */names.map(({ id, name, of }) => <li key={id} className={`ui-name ${of} gone`}>{name}</li>)}</ul>
      <canvas ref={above} aria-hidden="true" />
    </div>
  );
}
