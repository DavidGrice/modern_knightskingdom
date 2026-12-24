// The keyboard codes held down now, for what goes on as long as its key does: walking, and panning the build view.
import { useEffect, useRef, type MutableRefObject } from 'react';
import { isTyping } from '@/game/hotkeys';

export function useHeldKeys(): MutableRefObject<Record<string, boolean>> {
  const keys = useRef<Record<string, boolean>>({});
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (!isTyping(e)) keys.current[e.code] = true; };
    // (wherever it comes up: a key that went down in the world may come up in a text field)
    const up = (e: KeyboardEvent) => { keys.current[e.code] = false; };
    // a window that is left is not told when the key comes up: nothing is held any more, or the hero walks on alone
    const letGo = () => { keys.current = {}; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', letGo);
    };
  }, []);
  return keys;
}
