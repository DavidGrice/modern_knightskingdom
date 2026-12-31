'use client';
import { useEffect, useRef } from 'react';
import { PICTURE, pictureOf } from '../placePicture';

/** for how long a frame is painted at the picture of a place (milliseconds) */
const PAINTING = 8;

/** What a place looks like that the game has laid itself: it paints that too, while the place is looked at, and the next time
 *  goes on from there. */
export default function PlacePicture({ id, name }: { id: string; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let next = requestAnimationFrame(function paint() {
      const painted = pictureOf(id, PAINTING);
      if (!painted) return;
      canvas.current?.getContext('2d')?.drawImage(painted.picture, 0, 0);
      if (!painted.isDone) next = requestAnimationFrame(paint);
    });
    return () => cancelAnimationFrame(next);
  }, [id]);
  return <canvas key={id} ref={canvas} width={PICTURE[0]} height={PICTURE[1]} className="tr-picture" role="img" aria-label={name} />;
}
