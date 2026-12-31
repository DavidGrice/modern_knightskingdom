// Turning somebody round to see them from every side: pulled by the mouse or a finger, or with the arrow keys, as one sets a
// slider. Who stands there, and how they get to where they are turned to, is somebody else's business.
import { useRef, useState, type HTMLAttributes, type KeyboardEvent, type PointerEvent } from 'react';
import { quarterTurnOf } from '@/lib/math';

export const ROUND = 2 * Math.PI;
/** how far they turn for each pixel they are pulled, as an arrow key is pressed, and one of two buttons (radians) */
const PULL = 0.012, STEP = ROUND / 24;
export const PRESS = ROUND / 8;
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

/** `stand` holds how far they are turned (radians, to their left; any number of rounds). `slider` is for the element one takes
 *  hold of them by, `turnBy` for the buttons beside it. */
export function useTurning(stand: { turn: number }, label: string): { slider: HTMLAttributes<HTMLElement>; turnBy: (by: number) => void } {
  const [turn, setTurn] = useState(stand.turn);
  const pull = useRef<{ by: number; at: number } | null>(null); // which pointer has hold of them, and where it was last
  const turnTo = (to: number) => setTurn(stand.turn = to);
  const letGo = (e: PointerEvent) => { if (pull.current?.by === e.pointerId) pull.current = null; };
  return {
    turnBy: (by) => turnTo(stand.turn + by),
    slider: {
      role: 'slider',
      tabIndex: 0,
      'aria-label': label,
      'aria-valuemin': 0,
      'aria-valuemax': 360,
      'aria-valuenow': Math.round((turn / ROUND - Math.floor(turn / ROUND)) * 360),
      'aria-valuetext': SIDES[quarterTurnOf(turn)],
      onPointerDown: (e) => {
        if (pull.current || e.button) return; // (a second finger; another button than the first)
        pull.current = { by: e.pointerId, at: e.clientX };
        e.currentTarget.setPointerCapture(e.pointerId);
      },
      onPointerMove: (e) => {
        if (pull.current?.by !== e.pointerId) return;
        turnTo(stand.turn + (e.clientX - pull.current.at) * PULL);
        pull.current.at = e.clientX;
      },
      onPointerUp: letGo,
      onPointerCancel: letGo,
      onKeyDown: (e: KeyboardEvent) => {
        const to = turnedBy(e.key, stand.turn);
        if (to === null) return;
        e.preventDefault();
        turnTo(to);
      },
    },
  };
}
