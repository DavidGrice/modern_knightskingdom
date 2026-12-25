'use client';
import { useLayoutEffect, useRef } from 'react';
import type { Skin } from '@/skins/skin';
import type { DoorShape } from '@/skins/view';

/** a window that is being pulled larger gets its new picture when it has come to rest (ms) */
const AT_REST = 120;

/** The picture a style paints for the front door, over the whole window and as sharp as the screen is. */
export default function Cover({ skin, shape }: { skin: Skin; shape: DoorShape }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const painted = useRef<Skin | null>(null);
  useLayoutEffect(() => {
    const paint = () => {
      const { unit, view: { w, h } } = shape, sheet = canvas.current!;
      const sharp = Math.min(window.devicePixelRatio || 1, 2) * unit;
      sheet.width = Math.round(w * sharp);
      sheet.height = Math.round(h * sharp);
      const g = sheet.getContext('2d');
      if (!g) return;
      g.scale(sheet.width / w, sheet.height / h); // (to the very edge: a part of a pixel left bare would show as a line)
      skin.cover(g, shape.view);
      painted.current = skin;
    };
    if (painted.current !== skin) { paint(); return; } // (before one sees anything of it)
    const waiting = setTimeout(paint, AT_REST);
    return () => clearTimeout(waiting);
  }, [skin, shape]);
  return <canvas ref={canvas} className="cover" aria-hidden="true" />;
}
