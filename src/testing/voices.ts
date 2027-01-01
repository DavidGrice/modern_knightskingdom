// Ears for a test: the voice channel without any sound. `there` says whether the recordings of the new voices are installed; they
// are not in the repository, so a test hears them only this way.
import { vi } from 'vitest';
import { audio } from '@/lib/audio';

/** what is said on the voice channel, in order: the bank's sounds by their name, the new voices as `voices/<voice>/<line>` (also those
 *  whose recording is not there, which fall back at once). `end` has the last one end. */
export function listen(there = false) {
  const said: string[] = [];
  let end: (() => void) | undefined;
  const spy = vi.spyOn(audio, 'playVoice').mockImplementation((name, _volume, onEnd, onStart, onFail) => {
    said.push(name);
    if (name.startsWith('voices/') && !there) { onFail?.(); return; }
    end = onEnd;
    onStart?.();
  });
  return { said, spy, end: () => { const then = end; end = undefined; then?.(); } };
}
