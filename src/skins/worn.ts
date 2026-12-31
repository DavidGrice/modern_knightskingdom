// Which style the game wears: the one chosen in the options, which is kept with the settings, or the one that the address of the
// page names, to be looked at without choosing it.
import { create } from 'zustand';
import { useAppStore } from '@/game/store/appStore';
import { loadSkin } from './load';
import { isSkin, type SkinId } from './rows';

/** the one that the address names (`?style=vellum`) */
function inTheAddress(): SkinId | null {
  if (typeof window === 'undefined') return null;
  const id = new URLSearchParams(window.location.search).get('style');
  return isSkin(id) ? id : null;
}

/** the style on trial, until one is picked or the page is left */
export const useTrial = create<{ skin: SkinId | null }>(() => ({ skin: inTheAddress() }));

export function useWorn(): SkinId {
  const chosen = useAppStore((s) => s.settings.uiTheme);
  return useTrial((s) => s.skin) ?? chosen;
}

let picked: SkinId | null = null;

/** Chooses a style as soon as it is there, and of several the one that was picked last. False if it could not be fetched: what was worn stays on. */
export async function wear(id: SkinId): Promise<boolean> {
  picked = id;
  try {
    await loadSkin(id);
  } catch {
    return false;
  }
  if (picked === id) {
    useAppStore.getState().updateSettings({ uiTheme: id });
    useTrial.setState({ skin: null });
  }
  return true;
}
