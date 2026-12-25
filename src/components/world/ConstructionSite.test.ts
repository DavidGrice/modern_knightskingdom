// A building site shows the piece itself: the whole of it as a plan, and as much of it as is built.
import { createElement } from 'react';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FlameMaterial } from '@/lib/flames';
import { meshesOf } from '@/lib/meshesOf';
import { tall } from '@/testing/pieces';
import { mountScene } from '@/testing/scene';

// a wall two metres tall, as an exported model lies, with studs of the bricks' colour and a torch on it
const wall = vi.hoisted(() => ({ model: null as unknown }));
vi.mock('@/game/models', () => ({ useModel: () => wall.model }));
import ConstructionSiteModel from './ConstructionSite';

const named = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material) => Object.assign(new THREE.Mesh(geometry, material), { name });
const stone = new THREE.MeshStandardMaterial({ name: 'stone', color: 0x777777, map: new THREE.Texture(), vertexColors: true });
wall.model = new THREE.Group().add(
  named('stone', new THREE.BoxGeometry(4, 2, 1), stone),
  named('fire', new THREE.PlaneGeometry(0.2, 0.4), new FlameMaterial(new THREE.Texture())),
);

const site = async (progress: number) => {
  const mounted = await mountScene(createElement(ConstructionSiteModel, { url: '/wall.glb', size: [4, tall(2), 1], progress, worldY: 5, scale: 1.5 }));
  const shown = meshesOf(mounted.scene).filter((m) => m.name);
  const isPlan = (m: THREE.Mesh) => (m.material as THREE.MeshStandardMaterial).wireframe;
  return { plan: shown.filter(isPlan), built: shown.filter((m) => !isPlan(m)) };
};

describe('a building site', () => {
  it('is a plan at first: all of the piece in one faint outline, which casts no shadow, and no fire', async () => {
    const { plan, built } = await site(0);
    expect(plan.filter((m) => m.visible).map((m) => m.name)).toEqual(['stone']);
    expect(plan[0]).toMatchObject({ castShadow: false, receiveShadow: false });
    // of the plan's own colour, whatever the studs of the piece have
    expect(plan[0].material).toMatchObject({ map: null, vertexColors: false, transparent: true });
    expect(built).toEqual([]);
  });

  it('has as much of the piece itself stand in it as is built, from the ground up', async () => {
    const { built } = await site(0.25);
    expect(built.map((m) => [m.name, m.castShadow])).toEqual([['stone', true], ['fire', false]]);
    for (const { material } of built) {
      // a quarter of its two metres, half as large again, from the ground it stands on
      const [upTo] = (material as THREE.Material).clippingPlanes!;
      expect([upTo.normal.toArray(), upTo.constant]).toEqual([[0, -1, 0], 5.75]);
    }
    expect(stone.clippingPlanes).toBeNull(); // the finished pieces of its kind are whole
  });
});
