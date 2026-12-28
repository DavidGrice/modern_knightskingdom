'use client';
import { useLayoutEffect, useRef } from 'react';
import type { CoverView, Skin } from '@/skins/skin';
import type { DoorShape } from '@/skins/view';

/** a window that is being pulled larger gets its new picture when it has come to rest (ms) */
const AT_REST = 120;

/** Paints a style's cover, `dots` of them to a unit of its own. */
export function paintCover(sheet: HTMLCanvasElement, skin: Skin, view: CoverView, dots: number): void {
  sheet.width = Math.round(view.w * dots);
  sheet.height = Math.round(view.h * dots);
  const g = sheet.getContext('2d');
  if (!g) return;
  g.scale(sheet.width / view.w, sheet.height / view.h); // (to the very edge: a part of a pixel left bare would show as a line)
  skin.cover(g, view);
}

/** The picture a style paints for the front door, over the whole window and as sharp as the screen is. */
export default function Cover({ skin, shape }: { skin: Skin; shape: DoorShape }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const painted = useRef<{ skin: Skin; stage: boolean } | null>(null);
  useLayoutEffect(() => {
    const paint = () => {
      paintCover(canvas.current!, skin, shape.view, Math.min(window.devicePixelRatio || 1, 2) * shape.unit);
      painted.current = { skin, stage: shape.stage };
    };
    // another style, or another screen: before one sees anything of it
    if (painted.current?.skin !== skin || painted.current.stage !== shape.stage) { paint(); return; }
    const waiting = setTimeout(paint, AT_REST);
    return () => clearTimeout(waiting);
  }, [skin, shape]);
  return <canvas ref={canvas} className="cover" aria-hidden="true" />;
}
