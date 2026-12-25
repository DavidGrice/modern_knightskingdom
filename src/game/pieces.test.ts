// A piece of the catalogue put together: each of its bricks where the build has it, turned and painted as that says.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { meshesOf } from '@/lib/meshesOf';
import { GRID_UNIT } from '@/lib/scale';
import { boxOf } from '@/testing/measure';
import { hasFile, loadGlb } from '@/testing/assets';
import { models } from '@/testing/models';
import { GATE, GATEHOUSE, just, layOut, type Build } from './data/builds';
import { measured, urlOf } from './data/modelSizes';
import { modelsOf, putTogether } from './pieces';

const L = 'basic/12_l301000', [w, h, d] = measured(L);

describe('a piece of several bricks', () => {
  it('asks for their models one after the other', () => {
    expect(modelsOf({ unit: 1, of: [{ what: L, at: [0, 0, 0] }, { what: 'castle/14_l444400', at: [0, 0, 9] }, { what: L, at: [4, 0, 0] }] })).toEqual([
      urlOf(L), urlOf('castle/14_l444400'), urlOf(L),
    ]);
  });

  it('has each stand where the build says, upright, turned to the left and in its colour; and all of it on the ground', () => {
    const build: Build = { unit: 0.1, of: [
      { what: L, at: [0, 0, 0], colour: '#ff0000' }, { what: L, at: [0, 3, 0], turn: 1, colour: '#0000ff' }, { what: L, at: [6, 0, 0], turn: 3 },
    ] };
    const piece = putTogether(build, models.useModels(modelsOf(build))), [mesh, ...more] = meshesOf(piece);
    expect(more).toEqual([]);
    const { position, color } = mesh.geometry.attributes, boxes: Record<string, THREE.Box3> = {};
    for (let i = 0; i < position.count; i++) {
      const name = new THREE.Color().fromBufferAttribute(color as THREE.BufferAttribute, i).getHexString();
      (boxes[name] ??= new THREE.Box3()).expandByPoint(new THREE.Vector3().fromBufferAttribute(position as THREE.BufferAttribute, i));
    }
    const { size: [wide], bricks: [red, blue, own] } = layOut(build), half = [w, h, d].map((v) => v * 0.05);
    const at = ({ x, y, z }: { x: number; y: number; z: number }, hx: number, hz: number) => [x - hx, y, z - hz, x + hx, y + h * 0.1, z + hz].map((v) => expect.closeTo(v, 5));
    const box = ({ min, max }: THREE.Box3) => [...min, ...max];
    expect(Object.fromEntries(Object.entries(boxes).map(([name, its]) => [name, box(its)]))).toEqual({
      ff0000: at(red, half[0], half[2]), '0000ff': at(blue, half[2], half[0]), ffffff: at(own, half[2], half[0]),
    });
    const all = boxOf(piece);
    expect([all.min.x, all.min.y, all.max.x]).toEqual([-wide / 2, 0, wide / 2].map((v) => expect.closeTo(v, 5)));
  });

  it('leaves the models it is made of as they were, for whoever else draws them', () => {
    const url = urlOf(L), model = models.useModel(url), [mesh] = meshesOf(model), before = [mesh.parent, mesh.geometry, mesh.material];
    const material = mesh.material as THREE.MeshStandardMaterial, colour = material.color.getHexString();
    putTogether({ unit: 1, of: [{ what: L, at: [0, 0, 0], colour: '#ff0000' }] }, [model]);
    expect([mesh.parent, mesh.geometry, mesh.material, material.color.getHexString()]).toEqual([...before, colour]);
    expect(meshesOf(model)).toEqual([mesh]);
  });
});

describe('the pieces of the original itself', () => {
  const files = [...new Set([...modelsOf(GATEHOUSE), ...modelsOf(just('buildings/oc6095-2', 1))])];

  it.skipIf(!files.every(hasFile))('are as large as the build says, and their gate looks to where the walls do (this machine only)', async () => {
    for (const build of [GATE, GATEHOUSE]) {
      const piece = putTogether(build, await Promise.all(modelsOf(build).map(loadGlb))), { min, max } = boxOf(piece), [across, high, deep] = layOut(build).size;
      expect([...min, ...max]).toEqual([-across / 2, 0, -deep / 2, across / 2, high, deep / 2].map((v) => expect.closeTo(v, 2)));
    }
    // what looks out is to the north, as a wall's battlement is at a turn of 0. (The gate is the same from either side, but for
    // the tooth in the middle of its battlement, which stands on the outer edge.)
    const wall = just('buildings/mc007', GRID_UNIT);
    for (const [build, wide] of [[GATE, 0.9], [wall, Infinity]] as const) {
      const piece = putTogether(build, await Promise.all(modelsOf(build).map(loadGlb))), high = layOut(build).size[1], top = new THREE.Box3();
      piece.updateMatrixWorld(true);
      for (const { geometry, matrixWorld } of meshesOf(piece)) {
        const corners = geometry.getAttribute('position') as THREE.BufferAttribute, at = new THREE.Vector3();
        for (let i = 0; i < corners.count; i++) {
          at.fromBufferAttribute(corners, i).applyMatrix4(matrixWorld);
          if (at.y > high - 0.05 && Math.abs(at.x) < wide) top.expandByPoint(at);
        }
      }
      expect(top.max.z, build === wall ? 'the wall' : 'the gate').toBeLessThan(0.1);
    }
  });
});
