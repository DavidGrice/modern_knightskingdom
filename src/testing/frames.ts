// The page's frames, run by the test: whatever goes from frame to frame (useRafPoll, a gamepad's buttons, a focus that moves
// at the next one) stands still in between. For a test on a page (page.ts).
import { act } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

/** Takes the frames of every test of the file, or of the `describe` it is called in, into the test's hands. */
export function framesByHand() {
  const waiting = new Map<number, FrameRequestCallback>();
  let asked = 0, now = 0;
  const at = (ms: number) => act(() => {
    now = ms;
    const due = [...waiting.values()];
    waiting.clear();
    due.forEach((frame) => frame(ms));
  });
  beforeEach(() => {
    waiting.clear();
    now = 1000;
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => { waiting.set(++asked, frame); return asked; });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => { waiting.delete(id); });
  });
  afterEach(() => { vi.unstubAllGlobals(); });
  return {
    /** the frame at a time (milliseconds, as the browser gives it to whoever asked for one) */
    at,
    /** the frame so much later than the last one: whoever only has a look now and then has one by then */
    later: (ms = 1000) => at(now + ms),
    /** how many wait for the next frame */
    waiting: () => waiting.size,
  };
}
