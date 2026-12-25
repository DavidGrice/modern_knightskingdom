'use client';
// The front door: every screen outside of the game itself stands before the cover of the player's style, with a knight
// before its emblem. It stays while one goes from screen to screen; each screen lays its own things over it (door.css).
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import { useSkin } from '@/skins/Dressed';
import Cover from './Cover';
import Hero from './Hero';
import { knightOf, type Knight } from './knight';
import { useDoorShape } from './useDoorShape';

const Stage = createContext<(knight: Knight) => void>(() => {});

/** Says who stands at the door while this screen is up, and after it until another says so; null leaves whoever is there. */
export function useKnightAtTheDoor(knight: Knight | null): void {
  const calls = useContext(Stage);
  useEffect(() => { if (knight) calls(knight); }, [knight, calls]);
}

/** Who stands there before a screen has said so: the knight of the game one comes from (to its options, say), if it is one. */
function whoeverPlays(): Knight | null {
  const { character, inventory } = useGameStore.getState();
  return character && knightOf({ character, inventory });
}

export default function FrontDoor({ children }: { children: ReactNode }) {
  const skin = useSkin();
  const rem = useRef<HTMLElement>(null);
  const shape = useDoorShape(rem);
  const [knight, setKnight] = useState(whoeverPlays);
  const { fold, unit, view, foot, over } = shape;
  return (
    <div
      className="ui-screen door"
      data-fold={fold}
      style={{ '--unit': `${unit}px`, '--cx': view.cx, '--beside': view.page, '--foot': foot, '--over': `${over}px` } as CSSProperties}
    >
      <i ref={rem} className="rem" />
      <Cover skin={skin} shape={shape} />
      {knight && <Hero knight={knight} light={skin.light} shape={shape} />}
      <Stage value={setKnight}>{children}</Stage>
    </div>
  );
}

/** The name of the game, as the style writes it, with a line over it. */
export function Masthead({ children = 'A kingdom built of bricks' }: { children?: ReactNode }) {
  return (
    <header className="mast">
      <small>{children}</small>
      <h1><span>Knights&apos;</span> <span>Kingdom</span></h1>
    </header>
  );
}
