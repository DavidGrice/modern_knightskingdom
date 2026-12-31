'use client';
// A weapon or a piece of armor is given a name of its own here, or loses it again. Everywhere else it is called by it from then on.
import { useState, type FormEvent } from 'react';
import { Button, Field } from '@/components/ui/kit';
import { cleanName, designOf, LONGEST_NAME, type Piece } from '@/game/crafting/pieces';
import { nameOf } from '@/game/crafting/words';
import { useGameStore } from '@/game/store/gameStore';

/** (give it the piece's id as its `key`: what one has begun to write is for that one) */
export default function Naming({ piece }: { piece: Piece }) {
  const callIt = useGameStore((s) => s.callIt), [text, setText] = useState(piece.name ?? ''), name = cleanName(text);
  const done = (e: FormEvent) => { e.preventDefault(); callIt(piece.id, name); setText(name ?? ''); };
  return (
    <form className="shown-naming" onSubmit={done}>
      <Field label="A name of its own" value={text} maxLength={LONGEST_NAME} placeholder={nameOf(designOf(piece))} autoComplete="off" spellCheck={false} onChange={(e) => setText(e.target.value)} />
      <Button type="submit" mark="scroll" disabled={name === piece.name}>{name || !piece.name ? 'Name it' : 'Take its name away'}</Button>
    </form>
  );
}
