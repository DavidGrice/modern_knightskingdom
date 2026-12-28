'use client';
// Much of what is shown over the world lies in plain values that tell nobody when they change: where a raid has got to, the
// vigour left, the seconds a trial has still to run. Whoever shows one has a look at it every now and then, and all of these
// looks are taken from here, in one loop of animation frames that runs while there is anybody to look.
import { useEffect, useRef } from 'react';
import { logError } from '@/lib/errorLog';

interface Poll { every: number; last: number; look: () => void }
const polls = new Set<Poll>();
let frame: number | null = null;

function round(now: number) {
  frame = requestAnimationFrame(round);
  for (const poll of polls) {
    if (now - poll.last < poll.every) continue;
    poll.last = now;
    // (one that fails is not to keep the others from looking)
    try { poll.look(); } catch (e) { logError(e, 'poll'); }
  }
}

/** Calls `look` at most once every so many milliseconds (0: at every frame) while the component is there, and always the one
 *  given last: it may be another function at every render. */
export function useRafPoll(every: number, look: () => void): void {
  const latest = useRef(look);
  latest.current = look;
  useEffect(() => {
    const poll: Poll = { every, last: -Infinity, look: () => latest.current() };
    polls.add(poll);
    frame ??= requestAnimationFrame(round);
    return () => {
      polls.delete(poll);
      if (polls.size || frame === null) return;
      cancelAnimationFrame(frame);
      frame = null;
    };
  }, [every]);
}
