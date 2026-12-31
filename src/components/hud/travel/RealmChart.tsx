'use client';
// The travel map itself: the realm as the style that is worn paints its maps, a pin on every place that there is, and their names where
// there is room for them. A press on a pin only shows the place.
import { useEffect, useRef, type CSSProperties } from 'react';
import { useAppStore } from '@/game/store/appStore';
import type { MarkName } from '@/lib/marks';
import { memoLast } from '@/lib/memo';
import { useSkin } from '@/skins/Dressed';
import type { MapStyle } from '@/skins/skin';
import Icon from '../../ui/icons/Icon';
import { Slot } from '../../ui/kit';
import { dotsToPixel, plainOf, watchSheets } from '../map/sheets';
import { squares } from '../map/squares';
import { HALF_X, HALF_Z, HOME, SPOTS, theRealm } from './realm';

const BOX = { minX: -HALF_X, maxX: HALF_X, minZ: -HALF_Z, maxZ: HALF_Z };
/** for how long a frame is painted at it (milliseconds); and how wide its finest line is, in pixels where a rem is 16 of them */
const PAINTING = 8, LINE = 0.6;
/** (what has been painted is there still when the map is opened again) */
const paintedBy = memoLast((style: MapStyle, dots: number, thin: number) => {
  const land = squares(style, dots, thin, 0);
  land.show(theRealm());
  return land;
});

export interface Pin { id: string; name: string; mark: MarkName; /** what is to be known of it, for whoever cannot see it */ state: string; /** what is to be seen of that at the pin */ signs: readonly MarkName[] }

const placed = ([x, z]: readonly [number, number]) => ({ '--x': `${((x + HALF_X) / HALF_X) * 50}%`, '--z': `${((z + HALF_Z) / HALF_Z) * 50}%` }) as CSSProperties;

export default function RealmChart({ pins, on, onPick }: { pins: readonly Pin[]; on: string; onPick: (id: string) => void }) {
  const { map: style } = useSkin(), strong = useAppStore((s) => s.settings.strongContrast), own = useRef<HTMLCanvasElement>(null), paint = useRef(() => {});
  useEffect(() => {
    const sheet = own.current!, watch = watchSheets([sheet], () => paint.current());
    let next = 0;
    paint.current = () => {
      cancelAnimationFrame(next);
      const pixel = dotsToPixel(), [wide, high] = watch.dotsOf(sheet, pixel), g = sheet.getContext('2d');
      if (!wide || !high || !g) return;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const land = paintedBy(strong ? plainOf(sheet) : style, wide / (HALF_X * 2), (LINE * pixel * rem) / 16), times = wide / (HALF_X * 2 * land.dots);
      [sheet.width, sheet.height] = [wide, high];
      (function draw() {
        const more = land.paint(BOX, PAINTING), onto = (x: number, z: number) => [(x + HALF_X) * land.dots * times, (z + HALF_Z) * land.dots * times] as const;
        g.clearRect(0, 0, wide, high);
        land.each(BOX, (picture, left, top) => g.drawImage(picture, left * times + wide / 2, top * times + high / 2, land.side * times, land.side * times));
        land.standUp(g, BOX, onto, times);
        if (more) next = requestAnimationFrame(draw);
      })();
    };
    paint.current();
    return () => { watch.rest(); cancelAnimationFrame(next); };
  }, [style, strong]);
  return (
    <div className="ui-chart tr-chart">
      <canvas ref={own} aria-hidden="true" />
      <div className="tr-pins" role="group" aria-label="The places of the realm">
        <span className="ui-name house tr-name" style={placed(HOME)}>Your homestead</span>
        {pins.map(({ id, name, mark, state, signs }) => (
          <div key={id} className="tr-pin" style={placed(SPOTS[id].at)}>
            <Slot small mark={mark} name={`${name}, ${state}`} many={SPOTS[id].no} on={id === on} onPress={() => onPick(id)} />
            {!!signs.length && <span className="ui-name house tr-signs" aria-hidden="true">{signs.map((sign) => <Icon key={sign} name={sign} />)}</span>}
            {!SPOTS[id].no && <span className="ui-name house tr-name" aria-hidden="true">{name}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
