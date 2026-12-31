import { createElement as h } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { useAppStore } from '@/game/store/appStore';
import { mountScene } from '@/testing/scene';
import { useSharpness } from './useSharpness';

const want = (anisotropy: number) => useAppStore.setState(({ settings }) => ({ settings: { ...settings, anisotropy } }));

it('has a picture as sharp as the player wants, also when that is changed while it lies there, and no sharper than the card can', async () => {
  const lies = new THREE.Texture(), coming = new THREE.Texture();
  lies.needsUpdate = true;
  function Ground() {
    useThree().gl.capabilities.getMaxAnisotropy = () => 8;
    useSharpness(lies);
    useSharpness(coming);
    useSharpness(null);
    return null;
  }
  want(4);
  const { change, unmount } = await mountScene(h(Ground)), { version } = lies;
  expect([lies.anisotropy, coming.anisotropy]).toEqual([4, 4]);
  await change(() => want(2));
  expect([lies.anisotropy, lies.version]).toEqual([2, version + 1]); // (it goes to the card anew)
  await change(() => want(16));
  expect([lies.anisotropy, coming.anisotropy, coming.version]).toEqual([8, 8, 0]); // (one that has not come yet is not sent there)
  await unmount();
});
