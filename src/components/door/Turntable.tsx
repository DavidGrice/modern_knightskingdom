'use client';
// The stage at the front door: there one turns the knight round, with mouse, finger or the arrow keys, to see them from every
// side, and has them walk. It covers all there is beside the window about them (door.css).
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { quarterTurnOf } from '@/lib/math';
import { Button } from '../ui/kit';
import { turntable } from './turntable';

const ROUND = 2 * Math.PI;
/** how far they turn for each pixel they are pulled, as an arrow key is pressed, and one of the two buttons (radians) */
const PULL = 0.012, STEP = ROUND / 24, PRESS = ROUND / 8;
/** what one sees of them, a quarter turn after the other */
const SIDES = ['From the front', 'From their right', 'From behind', 'From their left'];

/** Where a key turns them to; null for any other key. */
function turnedBy(key: string, turn: number): number | null {
  const facing = Math.round(turn / ROUND) * ROUND; // (the shortest way to where they face one)
  switch (key) {
    case 'ArrowRight': case 'ArrowUp': return turn + STEP;
    case 'ArrowLeft': case 'ArrowDown': return turn - STEP;
    case 'PageUp': return turn + ROUND / 4;
    case 'PageDown': return turn - ROUND / 4;
    case 'Home': return facing;
    case 'End': return facing + ROUND / 2;
    default: return null;
  }
}

export default function Turntable({ walks, onWalk }: { walks: boolean; onWalk: (walks: boolean) => void }) {
  const [turn, setTurn] = useState(turntable.turn);
  const pull = useRef<{ by: number; at: number } | null>(null); // which pointer has hold of them, and where it was last
  const turnTo = (to: number) => setTurn(turntable.turn = to);
  // whoever stands there next faces one again
  useEffect(() => () => { turntable.turn = Math.round(turntable.turn / ROUND) * ROUND; }, []);

  const take = (e: PointerEvent<HTMLElement>) => {
    if (pull.current || e.button) return; // (a second finger; another button than the first)
    pull.current = { by: e.pointerId, at: e.clientX };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const drag = (e: PointerEvent) => {
    if (pull.current?.by !== e.pointerId) return;
    turnTo(turntable.turn + (e.clientX - pull.current.at) * PULL);
    pull.current.at = e.clientX;
  };
  const letGo = (e: PointerEvent) => { if (pull.current?.by === e.pointerId) pull.current = null; };
  const type = (e: KeyboardEvent) => {
    const to = turnedBy(e.key, turntable.turn);
    if (to === null) return;
    e.preventDefault();
    turnTo(to);
  };

  const words = walks ? 'Let them stand' : 'Let them walk';
  return (
    <div className="door-stage">
      <div
        className="door-turn"
        role="slider"
        tabIndex={0}
        aria-label="Turn your knight"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round((turn / ROUND - Math.floor(turn / ROUND)) * 360)}
        aria-valuetext={SIDES[quarterTurnOf(turn)]}
        onPointerDown={take}
        onPointerMove={drag}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onKeyDown={type}
      />
      <Button mark="turn" className="left" aria-label="Turn them to the left" onClick={() => turnTo(turntable.turn - PRESS)} />
      <Button mark="boot" className="last" aria-label={words} onClick={() => onWalk(!walks)}><span>{words}</span></Button>
      <Button mark="turn" aria-label="Turn them to the right" onClick={() => turnTo(turntable.turn + PRESS)} />
    </div>
  );
}
