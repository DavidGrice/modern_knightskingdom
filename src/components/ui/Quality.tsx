'use client';
// `data-quality` on <html>, for the stylesheets: "low" where a blurred ground costs more than the machine has to spare.
import { useEffect } from 'react';
import { useAppStore } from '@/game/store/appStore';

export default function Quality() {
  const low = useAppStore((s) => s.settings.graphicsQuality === 'performance');
  useEffect(() => { document.documentElement.dataset.quality = low ? 'low' : 'high'; }, [low]);
  return null;
}
