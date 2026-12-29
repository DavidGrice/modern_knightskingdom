// Whose figure is drawn a second time, all in one colour, for the line of light round a marked foe (markOverlay.ts): the foes',
// and what the player has of themselves before their eyes, which lies over such a light as it does over the world.
//
// Whoever draws one of these hands in the ref of its group and has nothing else to do with it.
import { useEffect, type RefObject } from 'react';
import type * as THREE from 'three';

type Drawn = RefObject<THREE.Object3D | null>;

/** the foes' figures, horses and all, by their ids */
export const figures = new Map<number, Drawn>();
/** the player's own hands, figure and horse */
export const covers = new Set<Drawn>();

/** This is what the foe of this id looks like. */
export function useFoeFigure(foeId: number, figure: Drawn): void {
  useEffect(() => {
    figures.set(foeId, figure);
    return () => { if (figures.get(foeId) === figure) figures.delete(foeId); };
  }, [foeId, figure]);
}

/** This is the player's own. */
export function useCover(cover: Drawn): void {
  useEffect(() => {
    covers.add(cover);
    return () => { covers.delete(cover); };
  }, [cover]);
}

/** what is drawn of it just now: nothing, if it or whatever it is in is hidden */
export function asDrawn({ current }: Drawn): THREE.Object3D | null {
  for (let at = current; at; at = at.parent) if (!at.visible) return null;
  return current;
}
