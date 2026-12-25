// The arrow of the build view's ghost: it lies on the ground before the front of the piece, and points the way that will look.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { frontOf, halvesOf, lookOf } from '@/game/data/fronts';
import { mountScene, type Mounted } from '@/testing/scene';
import BuildGhost, { type BuildGhostProps } from './BuildGhost';

let mounted: Mounted;
afterEach(async () => { await mounted.unmount(); });

/** the ghost of a piece of `type` at (30, -20), 2 m up, turned so far */
async function ghost(type: string, gyaw: number, front: BuildGhostProps['front']) {
  const def = BUILDABLE_BY_ID[type], [gsx, gh, gsz] = def.size;
  mounted = await mountScene(createElement(BuildGhost, {
    activeType: type, def, ghost: { x: 30, z: -20 }, rowCells: [], gyaw, gy: 2, gsx, gsz, gh, valid: true, useScale: 1, moving: null, placeFrac: 0,
    ghostEdges: new THREE.EdgesGeometry(new THREE.BoxGeometry(gsx, gh, gsz)), front, freeform: false, linkedTo: null, rowPreview: [],
    marquee: null, marqueeHits: [], waterRect: null, waterEval: {} as BuildGhostProps['waterEval'], blueprintEval: null, blueprintAffordable: true,
  }));
  mounted.scene.updateMatrixWorld(true);
  const cones: THREE.Mesh[] = [];
  mounted.scene.traverse((thing) => { if ((thing as THREE.Mesh).geometry?.type === 'ConeGeometry') cones.push(thing as THREE.Mesh); });
  return cones;
}

describe("the build view's arrow", () => {
  it('stands before the front of the piece and points away from it, whatever it is and however it is turned', async () => {
    for (const type of ['oc6096-4', 'oc6096-3', 'warcart', 'mc006', 'oc6094b5', 'window']) {
      for (const gyaw of [0, Math.PI / 2, 2.2]) {
        const [arrow] = await ghost(type, gyaw, { turn: frontOf(type), ...halvesOf(type) });
        const look = lookOf(type, gyaw), ahead = new THREE.Vector3(-Math.sin(look), 0, -Math.cos(look));
        const at = arrow.getWorldPosition(new THREE.Vector3()).sub(new THREE.Vector3(30, 2.12, -20));
        // (1.5 m long, it begins a third of a metre before the piece)
        expect(at.distanceTo(ahead.clone().multiplyScalar(halvesOf(type).along + 1.1)), type).toBeLessThan(1e-6);
        const tip = new THREE.Vector3(0, 1, 0).transformDirection(arrow.matrixWorld);
        expect(tip.distanceTo(ahead), type).toBeLessThan(1e-6);
        await mounted.unmount();
      }
    }
    await ghost('mc006', 0, null);
  });

  it('is not there for a piece that has no front', async () => {
    expect(await ghost('mc002', 0, null)).toEqual([]);
  });
});
