// Which style the game wears: the one chosen in the options, which is kept with the settings, or one on trial, to be looked
// at without choosing it.
import { create } from 'zustand';
import { useAppStore } from '@/game/store/appStore';
import { loadSkin } from './load';
import { isSkin, SKINS, type SkinId } from './rows';

/** the one that the address names (`?style=vellum`) */
function inTheAddress(): SkinId | null {
  if (typeof window === 'undefined') return null;
  const id = new URLSearchParams(window.location.search).get('style');
  return isSkin(id) ? id : null;
}

/** the style on trial, until another one is picked or the page is left */
export const useTrial = create<{ skin: SkinId | null }>(() => ({ skin: inTheAddress() }));

export function useWorn(): SkinId {
  const chosen = useAppStore((s) => s.settings.uiTheme);
  return useTrial((s) => s.skin) ?? chosen;
}

let picked: SkinId | null = null;

/** Wears a style as soon as it is there, and of several the one that was picked last. One that is open is chosen with that,
 *  any other is on trial. False if it could not be fetched: what was worn stays on. */
export async function wear(id: SkinId): Promise<boolean> {
  picked = id;
  try {
    await loadSkin(id);
  } catch {
    return false;
  }
  if (picked === id) {
    const { open } = SKINS.find((skin) => skin.id === id)!;
    if (open) useAppStore.getState().updateSettings({ uiTheme: id });
    useTrial.setState({ skin: open ? null : id });
  }
  return true;
}
