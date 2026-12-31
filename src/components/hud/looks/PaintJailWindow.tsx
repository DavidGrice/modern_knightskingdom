'use client';
// Richard's workbench at Challenge Ground VI, where his jail is painted, as he says: a color first, and then the door, the window or the
// battlements. The colors are those that one's own looks are picked from.
import { useState, type CSSProperties } from 'react';
import { useColours } from '@/components/character/useColours';
import { Button, Part, Setting, Swatch } from '@/components/ui/kit';
import { COLOUR_NAMES } from '@/game/data/colours';
import { swatchIndices } from '@/game/data/dyes';
import { JAIL_PARTS, type JailPart } from '@/game/data/jailSet';
import { useGameStore } from '@/game/store/gameStore';
import GameWindow from '../GameWindow';

const CALLED: Readonly<Record<JailPart, string>> = { door: 'The door', window: 'The window', battlements: 'The battlements' };

export default function PaintJailWindow() {
  const paint = useGameStore((s) => s.jailPaint), dyes = useGameStore((s) => s.dyes), { paintJail } = useGameStore.getState(), css = useColours();
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <GameWindow title="Paint Richard's Jail">
      <div className="lk-jail">
        <p>Pick a color, and then what you want to paint. You can paint over it as often as you like. Every Richard&apos;s Jail that you have looks like this.</p>
        <Part title="Colors">
          <p aria-live="polite">{picked === null ? 'You have picked none yet.' : COLOUR_NAMES[picked]}</p>
          <div className="ui-swatches paints">
            {swatchIndices(dyes).map((number) => <Swatch key={number} colour={css(number)} name={COLOUR_NAMES[number]} on={picked === number} onPick={() => setPicked(number)} />)}
          </div>
        </Part>
        <Part title="What to paint">
          {JAIL_PARTS.map((part) => (
            <Setting key={part} name={CALLED[part]} hint={paint[part] === null ? 'It is not painted yet.' : <><i className="ui-swatch" style={{ '--c': css(paint[part]!) } as CSSProperties} aria-hidden="true" /> {COLOUR_NAMES[paint[part]!]}</>}>
              <Button mark="palette" aria-label={`Paint ${CALLED[part].toLowerCase()}`} disabled={picked === null} onClick={() => paintJail(part, picked!)}>Paint it</Button>
            </Setting>
          ))}
        </Part>
      </div>
    </GameWindow>
  );
}
