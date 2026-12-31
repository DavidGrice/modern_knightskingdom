'use client';
// Somebody from head to foot, to be turned round: with a finger or the mouse, with the arrow keys, or by the two buttons beside what is
// said of them.
import { useRef, type ReactNode } from 'react';
import { PRESS, useTurning } from '@/components/character/useTurning';
import type { Knight } from '@/components/door/knight';
import { Button } from '@/components/ui/kit';
import Figure, { type Stand } from './Figure';

export default function Turnable({ knight, label, children }: { knight: Knight; label: string; children: ReactNode }) {
  const stand = useRef<Stand>({ turn: 0 }), { slider, turnBy } = useTurning(stand.current, label);
  return (
    <div className="turnable">
      <div className="turnable-stage" {...slider}><Figure stand={stand} knight={knight} /></div>
      <div className="turnable-told">
        <Button mark="turn" className="left" aria-label="Turn to the left" onClick={() => turnBy(-PRESS)} />
        {children}
        <Button mark="turn" aria-label="Turn to the right" onClick={() => turnBy(PRESS)} />
      </div>
    </div>
  );
}
