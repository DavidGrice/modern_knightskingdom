'use client';
// A picture painted by hand, as sharp as the screen is, in the stones of whatever style is worn.
import { useEffect, useRef, type ComponentProps } from 'react';
import { useAppStore } from '@/game/store/appStore';
import { useSkin } from '@/skins/Dressed';
import { twoColours } from '@/skins/twoColours';
import type { Look, Pen } from './plates';

/** paints a sheet of so many dots, which is empty */
export type Paint = (g: Pen, look: Look, wide: number, high: number) => void;

/** With stronger contrast every style has two colours and no more, which its stylesheet knows (skins/contrast.css). One look is
 *  kept, for the stones painted in it are. */
let plain: Look | null = null;
function plainLook(sheet: HTMLCanvasElement): Look {
  const said = getComputedStyle(sheet), ink = said.getPropertyValue('--plain-ink').trim() || '#000000', page = said.getPropertyValue('--plain').trim() || '#ffffff';
  if (plain?.plain!.ink !== ink || plain.plain!.page !== page) plain = { stones: twoColours(ink, page), plain: { ink, page } };
  return plain;
}

/** `paint` is called again whenever it is another function, and whenever its size or the style changes. Its size is its
 *  stylesheet's to say. */
export default function Drawn({ paint, ref, ...rest }: { paint: Paint } & ComponentProps<'canvas'>) {
  const own = useRef<HTMLCanvasElement>(null);
  const { stones } = useSkin(), strong = useAppStore((s) => s.settings.strongContrast);
  const draw = useRef(() => {});
  // (not before the page is laid out and dressed: the colours of stronger contrast are read off it)
  useEffect(() => {
    draw.current = () => {
      const sheet = own.current;
      if (!sheet) return;
      const dots = Math.min(window.devicePixelRatio || 1, 3);
      const wide = Math.round(sheet.clientWidth * dots), high = Math.round(sheet.clientHeight * dots), g = sheet.getContext('2d');
      if (!wide || !high || !g) return;
      sheet.width = wide; // (which empties it as well)
      sheet.height = high;
      paint(g, strong ? plainLook(sheet) : { stones }, wide, high);
    };
    draw.current();
  }, [paint, stones, strong]);
  useEffect(() => {
    const watch = new ResizeObserver(() => draw.current());
    watch.observe(own.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <canvas
      ref={(sheet) => {
        own.current = sheet;
        if (typeof ref === 'function') ref(sheet);
        else if (ref) ref.current = sheet;
      }}
      {...rest}
    />
  );
}
