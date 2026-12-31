'use client';
// The React side of game/ground.ts: laying the ground a component draws, and standing what never moves on it. What moves
// asks game/ground.ts itself, on every frame.
import { useLayoutEffect, useMemo, useSyncExternalStore, type RefObject } from 'react';
import type { Group } from 'three';
import { groundVersion, groundYIn, layLand, mountGround, takeUpLand, unmountGround, watchGround } from '@/game/ground';

/** Renders the component again whenever a piece of ground has come or gone: a place's ground loads after what stands on it
 *  has, and until then its height is that of nothing. */
export function useGroundVersion(): number {
  return useSyncExternalStore(watchGround, groundVersion, groundVersion);
}

/** groundYIn (game/ground.ts), and another function whenever a piece of ground has come or gone: whatever is worked out
 *  with it, and depends on it, is worked out again then. */
export function useGroundY(): typeof groundYIn {
  const version = useGroundVersion();
  return useMemo(() => {
    void version;
    return (world, x, z) => groundYIn(world, x, z);
  }, [version]);
}

/** Lays what `ground` holds as the land of a place of the realm, with what `over` holds over it, if anything does, for as long as
 *  the component that draws it stands: whether the player is there or not. */
export function useLand(place: string, ground: RefObject<Group | null>, over?: RefObject<Group | null>): void {
  useLayoutEffect(() => {
    layLand(place, ground.current, over?.current);
    return () => takeUpLand(place);
  }, [place, ground, over]);
}

/** ...and as the ground of a place behind a door of its own, `region`, which the player is in for as long as the component that draws it stands, with what `over`
 *  holds over it, if anything does. A layout effect: whatever stands on it is in its place in the first frame that shows
 *  either. */
export function useVisitedGround(region: string, ground: RefObject<Group | null>, over?: RefObject<Group | null>): void {
  useLayoutEffect(() => {
    mountGround(region, ground.current, over?.current);
    return unmountGround;
  }, [region, ground, over]);
}
