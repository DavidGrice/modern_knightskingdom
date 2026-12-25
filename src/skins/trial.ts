import { isSkin, type SkinId } from './rows';

/** A style to look at without choosing it: `?style=vellum` in the address wears it until the page is left, one that is not
 *  open yet too. */
export function skinOnTrial(): SkinId | null {
  if (typeof window === 'undefined') return null;
  const asked = new URLSearchParams(window.location.search).get('style');
  return isSkin(asked) ? asked : null;
}
