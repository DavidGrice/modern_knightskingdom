'use client';
// The round instrument: the land about whoever stands in the middle of it, and round that the compass, the hour, and what lies past
// the map's edge. The kit says how large it is (`.ui-dial`), the style how it looks (round.ts paints it with that), and `view`, which
// is asked at every picture of the game, what there is to be seen.
import { useEffect, useRef } from 'react';
import { useAppStore } from '@/game/store/appStore';
import { useSkin } from '@/skins/Dressed';
import { plainMap } from '@/skins/plainMap';
import type { MapStyle } from '@/skins/skin';
import { useRafPoll } from '../useRafPoll';
import { RING_ROOM, roundMap, type RoundView } from './round';

/** where every picture has to be cheap the map is painted at every other one, or so (milliseconds) */
const SPARING = 32;
/** a point of the map (skins/skin.ts, `MapStyle`) is one pixel or so; its marks and letters are painted as if it were this at the
 *  least, however small it is on a phone */
const LEAST = 0.42;

const dotsToPixel = (): number => Math.min(window.devicePixelRatio || 1, 3);
/** How many dots wide a sheet is to be: just as many as the screen has under it, if the browser has `told` that, or it would be smeared
 *  over them. That may be one more or less than its width in the page's own whole pixels comes to; if it is another altogether it is
 *  from before the page was laid out anew, or more than are painted. */
function dotsOf(sheet: HTMLCanvasElement, dots: number, told: ReadonlyMap<Element, number>): number {
  const about = sheet.clientWidth * dots, exact = told.get(sheet);
  return exact && Math.abs(exact - about) <= 1 + dots / 2 ? exact : Math.round(about);
}

/** With stronger contrast every style has two colours and no more, which its stylesheet knows, and its letters (skins/contrast.css). */
function plainOf(sheet: HTMLElement): MapStyle {
  const said = getComputedStyle(sheet), value = (name: string, or: string) => said.getPropertyValue(name).trim() || or;
  return plainMap(value('--plain-ink', '#000000'), value('--plain', '#ffffff'), `${value('--weight-head', '700')} $ ${value('--face-head', 'sans-serif')}`);
}

/** Whether these are the same: told by its parts, each of which is another one as soon as anything in it is. */
const isSame = (a: RoundView, b: RoundView): boolean => (Object.keys(a) as (keyof RoundView)[]).every((part) => a[part] === b[part]);

/** `label`: what a screen reader says it is. `view` gives null while there is nothing to see: then it stays as it is. */
export default function Dial({ label, view }: { label: string; view: () => RoundView | null }) {
  const { map: style } = useSkin(), strong = useAppStore((s) => s.settings.strongContrast), sparing = useAppStore((s) => s.settings.graphicsQuality === 'performance');
  const map = useRef<HTMLCanvasElement>(null), ring = useRef<HTMLCanvasElement>(null);
  /** what paints it, for this many dots of the screen to a pixel of the page; the last view it painted, and whether there is more of that to come */
  const painter = useRef<{ paint: ReturnType<typeof roundMap>; dots: number; seen: RoundView | null; more: boolean } | null>(null);
  const fit = useRef(() => {});

  // (not before the page is laid out and dressed: how large it is, and the colours of stronger contrast, are read off it)
  useEffect(() => {
    const [sheet, about] = [map.current!, ring.current!], told = new Map<Element, number>();
    painter.current = null;
    fit.current = () => {
      const dots = dotsToPixel(), across = dotsOf(sheet, dots, told), long = told.has(about) ? dotsOf(about, dots, told) : Math.ceil((RING_ROOM * across) / 100);
      if (!across || (across === sheet.width && long === about.width && dots === painter.current?.dots)) return; // (out of sight it has no size, and keeps what it has painted)
      sheet.width = sheet.height = across;
      about.width = about.height = long;
      painter.current = { paint: roundMap(strong ? plainOf(sheet) : style, across, Math.max(1, (LEAST * 200 * dots) / across), long), dots, seen: null, more: false };
    };
    fit.current();
    const watch = new ResizeObserver((all) => {
      for (const { target, devicePixelContentBoxSize: size } of all) if (size) told.set(target, size[0].inlineSize);
      fit.current();
    });
    try { for (const one of [sheet, about]) watch.observe(one, { box: 'device-pixel-content-box' }); } catch { watch.observe(sheet); } // (not every browser tells that)
    return () => watch.disconnect();
  }, [style, strong]);

  useRafPoll(sparing ? SPARING : 0, () => {
    if (painter.current && painter.current.dots !== dotsToPixel()) fit.current(); // (the window has gone to another screen)
    const on = painter.current, now = on && view(), g = map.current?.getContext('2d'), about = ring.current?.getContext('2d');
    if (!on || !now || !g || !about || (on.seen && !on.more && isSame(on.seen, now))) return;
    on.more = on.paint.paintMap(g, now);
    on.paint.paintRing(about, now);
    on.seen = now;
  });
  return <div className="ui-dial" role="img" aria-label={label}><canvas ref={map} className="map" /><canvas ref={ring} className="ring" /></div>;
}
