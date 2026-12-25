'use client';
import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import Plaque from '@/components/ui/Plaque';
import { useAppStore } from '@/game/store/appStore';
import { loadSkin } from './load';
import { SKINS, type SkinId } from './rows';
import type { Skin } from './skin';
import { useWorn } from './worn';

const Worn = createContext<Skin | null>(null);

/** The style the game wears just now. */
export function useSkin(): Skin {
  const skin = useContext(Worn);
  if (!skin) throw new Error('useSkin outside of <Dressed>');
  return skin;
}

/** Puts the chosen style on everything within, once it is there. When another one is chosen the old one stays on until the
 *  new one has come, and then the whole screen changes at once; one that does not come is not put on. */
export default function Dressed({ children }: { children: ReactNode }) {
  const id = useWorn();
  const [worn, setWorn] = useState<{ id: SkinId; skin: Skin } | null>(null);
  const [lost, setLost] = useState<unknown>(null);

  // (in an effect: Next puts a stylesheet that comes later into the page by a render of its own, which cannot be asked for
  // in the middle of another)
  useEffect(() => {
    let wanted = true;
    loadSkin(id).then((skin) => { if (wanted) setWorn({ id, skin }); }, (e) => { if (wanted) setLost(e); });
    return () => { wanted = false; };
  }, [id]);

  useLayoutEffect(() => {
    if (!worn) return;
    document.documentElement.dataset.skin = worn.id;
    const { ground } = SKINS.find((skin) => skin.id === worn.id)!;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ground);
  }, [worn]);

  // (as the page's own first script has it: early.ts)
  const { wordSize, strongContrast } = useAppStore((s) => s.settings);
  useLayoutEffect(() => {
    const page = document.documentElement;
    page.style.setProperty('--ui-size', String(wordSize));
    if (strongContrast) page.dataset.contrast = 'more';
    else delete page.dataset.contrast;
  }, [wordSize, strongContrast]);

  if (worn) return <Worn value={worn.skin}><Dyes of={worn.skin} />{children}</Worn>;
  if (lost) throw lost; // (there is nothing to show the game in: app/error.tsx)
  return <Plaque since={performance.now()}>Saddling up</Plaque>;
}

const RUNS = [.3, .62, 1];

function Dyes({ of: { dyes } }: { of: Skin }) {
  if (!dyes) return null;
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      {Object.entries(dyes).map(([of, colours]) => (
        <linearGradient key={of} id={`dye-${of}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          {colours.map((colour, i) => <stop key={i} offset={RUNS[i]} stopColor={colour} />)}
        </linearGradient>
      ))}
    </svg>
  );
}
