'use client';
import { useMemo, useSyncExternalStore } from 'react';
import { drawnFor, placesNow, watchPlaces } from '@/game/realm/about';
import { useGameStore } from '@/game/store/gameStore';

/** The places whose things are drawn just now (null: home): the one the player is in, and those they can see from there. */
export function usePlacesAbout(): readonly (string | null)[] {
  const destination = useGameStore((s) => s.destination), places = useSyncExternalStore(watchPlaces, placesNow, placesNow);
  return useMemo(() => drawnFor(destination, places), [destination, places]);
}
/** whether what is at home is */
export const useIsHomeAbout = (): boolean => usePlacesAbout().includes(null);
