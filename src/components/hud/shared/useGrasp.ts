'use client';
// How a hand takes hold of something flat that goes on past its edges, such as a map: the mouse or one finger moves it along, two
// fingers draw it out or press it together, and a notch of the wheel is one step nearer or farther.
import { useEffect, useRef, type RefObject } from 'react';

/** a place on it, from its middle, or how far it is moved (pixels of the page) */
export interface Place { readonly left: number; readonly top: number }

export interface Hands {
  /** moved along by so much */
  drag: (by: Place) => void;
  /** drawn out to so many times its size, about this place */
  spread: (times: number, at: Place) => void;
  /** the last finger has let go of it */
  rest: () => void;
  /** one step nearer (1) or farther (-1), about this place */
  step: (by: 1 | -1, at: Place) => void;
}

/** A notch of a wheel is so many pixels, by what most browsers say, but some say less: whatever comes by itself (nothing for so many
 *  milliseconds before it) and is no less than that is one. */
const NOTCH = 100, LEAST = 40, ALONE = 60;
/** what has come in smaller pieces, from a pad that two fingers move over, is forgotten after such a rest (milliseconds) */
const REST = 300;
/** the browsers that count a wheel in lines or in pages: so many pixels is one */
const UNITS = [1, NOTCH / 3, NOTCH] as const;
/** two fingers drawn apart on such a pad come as a wheel with Ctrl held, in much smaller pieces */
const DRAWN = 10;
/** What two fingers swipe over a pad goes a long way, and rolls on by itself: its small pieces count for so much. */
const SWIPED = 0.4;

/** Says how many steps nearer (or farther, below nought) a wheel goes with this event at this time (milliseconds). */
export function wheelSteps(): (e: Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>, now: number) => number {
  let sum = 0, last = -Infinity;
  return ({ deltaY, deltaMode, ctrlKey }, now) => {
    const by = deltaY * UNITS[deltaMode], since = now - last;
    last = now;
    if (since > REST || by * sum < 0) sum = 0;
    if (since > ALONE && Math.abs(by) >= LEAST) sum = Math.sign(by) * NOTCH;
    else sum += by * (Math.abs(by) >= LEAST ? 1 : ctrlKey ? DRAWN : SWIPED);
    const steps = Math.trunc(sum / NOTCH);
    sum -= steps * NOTCH;
    return -steps;
  };
}

export function useGrasp(on: RefObject<HTMLElement | null>, hands: Hands): void {
  const latest = useRef(hands);
  latest.current = hands;
  useEffect(() => {
    const own = on.current!, down = new Map<number, { x: number; y: number }>(), steps = wheelSteps();
    const placeOf = (x: number, y: number): Place => {
      const { left, top, width, height } = own.getBoundingClientRect();
      return { left: x - left - width / 2, top: y - top - height / 2 };
    };
    /** the middle between the first two fingers, or where the only one is, and how far they are apart */
    const held = () => {
      const [a, b = a] = down.values();
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    const press = (e: PointerEvent) => {
      if (e.button) return; // (another button of the mouse)
      own.setPointerCapture(e.pointerId);
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };
    const move = (e: PointerEvent) => {
      const one = down.get(e.pointerId);
      if (!one) return;
      if (e.pointerType === 'mouse' && !e.buttons) { lift(e); return; } // (it was let go of where nobody told us, such as over the browser's own menu)
      const was = held();
      [one.x, one.y] = [e.clientX, e.clientY];
      const now = held();
      latest.current.drag({ left: now.x - was.x, top: now.y - was.y });
      if (was.apart && now.apart) latest.current.spread(now.apart / was.apart, placeOf(now.x, now.y));
    };
    const lift = (e: PointerEvent) => { if (down.delete(e.pointerId) && !down.size) latest.current.rest(); };
    const turn = (e: WheelEvent) => {
      e.preventDefault();
      const by = steps(e, e.timeStamp);
      for (let n = Math.abs(by); n > 0; n--) latest.current.step(by > 0 ? 1 : -1, placeOf(e.clientX, e.clientY));
    };
    own.addEventListener('pointerdown', press);
    own.addEventListener('pointermove', move);
    own.addEventListener('pointerup', lift);
    own.addEventListener('pointercancel', lift);
    own.addEventListener('lostpointercapture', lift);
    own.addEventListener('wheel', turn, { passive: false }); // (or the browser would make all of the page larger)
    return () => {
      own.removeEventListener('pointerdown', press);
      own.removeEventListener('pointermove', move);
      own.removeEventListener('pointerup', lift);
      own.removeEventListener('pointercancel', lift);
      own.removeEventListener('lostpointercapture', lift);
      own.removeEventListener('wheel', turn);
    };
  }, [on]);
}
