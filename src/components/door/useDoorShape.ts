'use client';
import { useLayoutEffect, useMemo, useState, type RefObject } from 'react';
import { doorShape, type DoorShape, type Stands } from '@/skins/view';

/** What the door is measured by, in one piece, so that the same again is no change: the window, a rem, and how far down a
 *  notch reaches into it (pixels). */
function measured(): string {
  const page = getComputedStyle(document.documentElement);
  return [window.innerWidth, window.innerHeight, parseFloat(page.fontSize), parseFloat(page.getPropertyValue('--notch')) || 0].join();
}

function shapeOf(measures: string, stage: boolean): DoorShape {
  const [width, height, size, notch] = measures.split(',').map(Number);
  return doorShape(width, height, size, notch, stage);
}

/** How the front door folds in this window (skins/view.ts) for what `stands` there, told anew as the window changes or the
 *  size of words, by which everything on it is measured: `rem` is an element of one rem. */
export function useDoorShape(rem: RefObject<HTMLElement | null>, stands: Stands): DoorShape {
  const [measures, setMeasures] = useState(measured);
  useLayoutEffect(() => {
    const again = () => setMeasures(measured());
    const watch = new ResizeObserver(again);
    watch.observe(rem.current!);
    window.addEventListener('resize', again);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', again);
    };
  }, [rem]);
  // (the very same for every screen in a wide window: nothing on the cover has to change from one to the next)
  const plain = useMemo(() => shapeOf(measures, false), [measures]);
  const stage = useMemo(() => (plain.fold === 'wide' ? plain : shapeOf(measures, true)), [measures, plain]);
  return stands === 'stage' ? stage : plain;
}
