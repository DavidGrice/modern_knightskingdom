'use client';
import { useLayoutEffect, useState, type RefObject } from 'react';
import { same } from '@/lib/same';

/** What a screen that folds is measured by, in pixels: the window, one rem, and how far a notch reaches into it from above. */
export interface Measures { width: number; height: number; rem: number; notch: number }

function measured(): Measures {
  const page = getComputedStyle(document.documentElement);
  return {
    width: window.innerWidth, height: window.innerHeight,
    rem: parseFloat(page.fontSize), notch: parseFloat(page.getPropertyValue('--notch')) || 0,
  };
}

/** The window's measures, told anew as it changes or the size of words, by which everything in it is measured: `rem` is an
 *  element of one rem on the screen (`<i className="ui-rem" />`). As long as nothing has changed it is the same object. */
export function useMeasures(rem: RefObject<HTMLElement | null>): Measures {
  const [measures, setMeasures] = useState(measured);
  useLayoutEffect(() => {
    const again = () => setMeasures((was) => { const now = measured(); return same(was, now) ? was : now; });
    const watch = new ResizeObserver(again);
    watch.observe(rem.current!);
    window.addEventListener('resize', again);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', again);
    };
  }, [rem]);
  return measures;
}
