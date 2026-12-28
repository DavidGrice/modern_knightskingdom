'use client';
import { useEffect, useState } from 'react';
import { loadPalette, type Colours } from '@/lib/minifig';

/** The game's palette for a screen: a colour's number in it as CSS has colours, and nothing until it has been loaded. */
export function useColours(): (number: number) => string {
  const [colours, setColours] = useState<Colours | null>(null);
  useEffect(() => {
    let here = true;
    loadPalette().then((loaded) => { if (here) setColours(loaded); }, (e) => console.error('palette load failed', e));
    return () => { here = false; };
  }, []);
  return (number) => (colours?.[number] ? `rgb(${colours[number].join(' ')})` : 'transparent');
}
