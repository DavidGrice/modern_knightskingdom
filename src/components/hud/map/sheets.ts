// The sheets on the page that a map is painted on: how many dots each of them has, and the colors of stronger contrast.
import { memoLast } from '@/lib/memo';
import { plainMap } from '@/skins/plainMap';
import type { MapStyle } from '@/skins/skin';

/** How many dots of the screen are a pixel of the page. (More than three nobody can tell apart, and each has to be painted.) */
export const dotsToPixel = (): number => Math.min(window.devicePixelRatio || 1, 3);

/** Calls `changed` whenever the page gives one of these sheets another size, until it is told to `rest`. */
export function watchSheets(sheets: readonly HTMLCanvasElement[], changed: () => void) {
  /** how many dots of the screen lie under each, wide and high, as the browser tells it */
  const told = new Map<Element, readonly [wide: number, high: number]>();
  const watch = new ResizeObserver((all) => {
    for (const { target, devicePixelContentBoxSize: size } of all) if (size) told.set(target, [size[0].inlineSize, size[0].blockSize]);
    changed();
  });
  try { for (const one of sheets) watch.observe(one, { box: 'device-pixel-content-box' }); } catch { watch.observe(sheets[0]); } // (not every browser tells that)
  return {
    isTold: (sheet: HTMLCanvasElement): boolean => told.has(sheet),
    /** How many dots wide and high a sheet is to be, with so many to a pixel: just as many as the screen has under it, if the browser
     *  has told that, or it would be smeared over them. That may be one more or less than its size in the page's own whole pixels
     *  comes to; if it is another altogether it is from before the page was laid out anew, or more than are painted. */
    dotsOf(sheet: HTMLCanvasElement, dots: number): readonly [wide: number, high: number] {
      const [wide, high] = told.get(sheet) ?? [], fits = (pixels: number, exact = 0) => (exact && Math.abs(exact - pixels * dots) <= 1 + dots / 2 ? exact : Math.round(pixels * dots));
      return [fits(sheet.clientWidth, wide), fits(sheet.clientHeight, high)];
    },
    rest: (): void => watch.disconnect(),
  };
}

const plain = memoLast(plainMap);
/** With stronger contrast every style has two colors and no more, which its stylesheet knows, and its letters (skins/contrast.css). */
export function plainOf(sheet: HTMLElement): MapStyle {
  const said = getComputedStyle(sheet), value = (name: string, or: string) => said.getPropertyValue(name).trim() || or;
  return plain(value('--plain-ink', '#000000'), value('--plain', '#ffffff'), `${value('--weight-head', '700')} $ ${value('--face-head', 'sans-serif')}`);
}
