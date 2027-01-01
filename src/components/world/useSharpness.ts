'use client';
// How sharp the pictures on the ground stay when one looks along them ("Sharp at a slant" in the options): a picture without this
// is a blur there. It can be changed while the world stands, for the options lie over it.
import { useLayoutEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useAppStore } from '@/game/store/appStore';

/** Keeps `picture` as sharp as the player wants it, up to what the graphics card can do. */
export function useSharpness(picture: THREE.Texture | null | undefined): void {
  const gl = useThree((s) => s.gl), wanted = useAppStore((s) => s.settings.anisotropy);
  useLayoutEffect(() => {
    const sharp = Math.min(wanted, gl.capabilities.getMaxAnisotropy());
    if (!picture || picture.anisotropy === sharp) return;
    picture.anisotropy = sharp;
    if (picture.version > 0) picture.needsUpdate = true; // (the card hears of it with the picture alone. One that is still to come brings it along)
  }, [picture, wanted, gl]);
}
