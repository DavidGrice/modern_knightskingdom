// What is in a figure's hand when it takes up another weapon.
import { createElement as h } from 'react';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { mountScene, type Mounted } from '@/testing/scene';
import { InRightHand } from './held';

/** things that are still on their way, by their names */
const slow = new Map<string, (thing: THREE.Mesh) => void>();
vi.mock('@/lib/rig/moulds', () => ({
  loadMould: ({ mould, metal }: { mould: string; metal?: string }) => {
    const thing = Object.assign(new THREE.Mesh(), { name: `${metal} ${mould}` });
    return mould === 'spear' || metal === 'star' ? new Promise((there) => { slow.set(thing.name, () => there(thing)); }) : Promise.resolve(thing);
  },
}));

let world: Mounted | null = null;
afterEach(async () => { await world?.unmount(); world = null; });

it('the old one is not left in it while the new one is on its way; one that is only made of another metal is', async () => {
  let take!: (holding: Parameters<typeof InRightHand>[0]) => void;
  const { useState } = await import('react');
  const Hand = () => {
    const [holding, set] = useState<Parameters<typeof InRightHand>[0]>({ has: 'sword' });
    take = set;
    return h(InRightHand, holding);
  };
  world = await mountScene(h(Hand));
  const inHand = () => world!.scene.getObjectsByProperty('type', 'Mesh').map(({ name }) => name);
  expect(inHand()).toEqual(['iron sword']);
  await world.change(() => take({ has: 'spear' }));
  expect(inHand()).toEqual([]);
  await world.change(() => slow.get('iron spear')!(new THREE.Mesh()));
  expect(inHand()).toEqual(['iron spear']);
  await world.change(() => take({ has: 'spear', design: { kind: 'spear', plan: 'base', metal: 'steel', grip: 'plain', jewels: [] } }));
  expect(inHand()).toEqual(['iron spear']);
  await world.change(() => slow.get('steel spear')!(new THREE.Mesh()));
  expect(inHand()).toEqual(['steel spear']);
});
