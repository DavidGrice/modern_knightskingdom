import { useEffect, type RefObject } from 'react';

/** The keyboard's focus is in a window as long as it is open, and goes back to where it was when it is shut. (The button one has
 *  pressed can go with what it did: then one goes on in the window, and not at the top of the page.) */
export function useKeepsFocus(window_: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, own = window_.current!;
    own.focus({ preventScroll: true });
    const watch = new MutationObserver(() => { if (document.activeElement === document.body) own.focus({ preventScroll: true }); });
    watch.observe(own, { childList: true, subtree: true });
    return () => {
      watch.disconnect();
      before?.focus({ preventScroll: true });
    };
  }, []);
}
