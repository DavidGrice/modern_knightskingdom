'use client';
// A picture of the great hall as far as it is laid. Stones that are poured into it fly to their places one after another,
// from where they were poured.
import { useCallback, useLayoutEffect, useRef, useState, type ComponentProps } from 'react';
import { pouredIn, type PictureId, type Poured } from '@/game/mosaic/pictures';
import { calm } from '@/lib/calm';
import Drawn, { type Paint } from './Drawn';
import { flyingAt, newlyLaid, paintPicture, pictureFit } from './pictures';

/** which stones are in the air, and how far each has come; none after all of them have landed */
function useFlying(id: PictureId, poured: Poured, from: number | null): ReadonlyMap<number, number> | undefined {
  const [flying, setFlying] = useState<ReadonlyMap<number, number>>(), was = useRef({ id, poured }), start = useRef(from);
  start.current = from;
  // (before anything is painted: else all of them would lie there for the length of a frame)
  useLayoutEffect(() => {
    const before = was.current;
    was.current = { id, poured };
    if (before.id !== id || before.poured === poured || calm()) { setFlying(undefined); return; }
    const stones = newlyLaid(before.poured, poured, start.current), began = performance.now();
    let frame = 0;
    const go = (now: number) => {
      const left = flyingAt(stones, now - began);
      setFlying(left.size ? left : undefined);
      if (left.size) frame = requestAnimationFrame(go);
    };
    go(began);
    return () => cancelAnimationFrame(frame);
  }, [id, poured]);
  return flying;
}

/** `next`: the places that would be filled next. `from`: the place that was pressed last, if one was. */
export default function PictureBoard({ id, poured, next, from, ...rest }: {
  id: PictureId; poured: Poured; next: readonly number[]; from: number | null;
} & Omit<ComponentProps<typeof Drawn>, 'id' | 'paint'>) {
  const flying = useFlying(id, poured, from);
  const paint: Paint = useCallback((g, look, wide, high) => {
    paintPicture(g, look, id, { laid: pouredIn(poured), flying, next }, pictureFit(wide, high));
  }, [id, poured, flying, next]);
  return <Drawn paint={paint} {...rest} />;
}
