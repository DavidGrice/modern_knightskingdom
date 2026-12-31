'use client';
import { useState } from 'react';
import { isDarkOut } from '@/game/nightLights';
import { useWorldFrame } from './useWorldFrame';

/** whether it is so dark that people carry torches; draws whoever asks again only as that changes */
export function useDark(): boolean {
  const [isDark, setDark] = useState(() => isDarkOut(false));
  useWorldFrame(() => {
    const now = isDarkOut(isDark);
    if (now !== isDark) setDark(now);
  });
  return isDark;
}
