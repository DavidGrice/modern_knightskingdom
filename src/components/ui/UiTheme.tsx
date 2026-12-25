'use client';
// What the stylesheets from before the kit (src/styles/kk-*.css) go by, on <html>: `data-kk-lane`, the style, of which they
// know four, and `data-kk-quality`, "low" where blurred grounds cost too much. It goes with them.
import { useEffect } from 'react';
import { useAppStore } from '@/game/store/appStore';
import type { SkinId } from '@/skins/rows';

const LANES: readonly SkinId[] = ['glass', 'metal', 'chrome', 'leather'];

/** the style that the screens which are not made of the kit yet are shown in */
export const laneOf = (skin: SkinId): SkinId => (LANES.includes(skin) ? skin : 'glass');

export default function UiTheme() {
  const uiTheme = useAppStore((s) => s.settings.uiTheme);
  const graphicsQuality = useAppStore((s) => s.settings.graphicsQuality);

  useEffect(() => {
    document.documentElement.dataset.kkLane = laneOf(uiTheme);
  }, [uiTheme]);

  useEffect(() => {
    document.documentElement.dataset.kkQuality = graphicsQuality === 'performance' ? 'low' : 'high';
  }, [graphicsQuality]);

  return null;
}
