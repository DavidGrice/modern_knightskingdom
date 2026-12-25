import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { hasFile } from '@/testing/assets';
import { NOSE, SADDLE_Y } from './horses';
import { meshesOf } from './meshesOf';
import { loadObjMtl } from './obj/load';
import figures from './rig/figures.generated.json';
import { UNIT } from './scale';

const onFoot = figures.minifigrichardstrong03, mounted = figures.minifigrichardstrong01;

describe("whoever is in the saddle sits as the original's own two riders do", () => {
  it('as high: every joint of theirs that they do not hold their reins with is so much over where it is on foot', () => {
    for (const rider of [mounted, figures.minifigcedricbull02]) {
      for (const bone of ['hips', 'body', 'head', 'leftleg', 'leftfoot'] as const) {
        expect((onFoot[bone].at[1] - rider[bone].at[1]) * UNIT, bone).toBeCloseTo(SADDLE_Y, 4); // (files grow downwards)
      }
    }
  });

  it.skipIf(!hasFile('/assets/minifigs/minifigrichardstrong01.obj'))('as far behind the nose of the horse (this machine only)', async () => {
    const his = Object.values(mounted).flatMap((bone) => [...bone.parts, ...'holds' in bone ? bone.holds : []]), horse = new THREE.Box3();
    for (const part of meshesOf(await loadObjMtl('/assets/minifigs/', 'minifigrichardstrong01'))) {
      if (!his.includes(parseInt(part.name, 10))) horse.expandByObject(part);
    }
    expect((mounted.hips.at[2] - horse.min.z) * UNIT).toBeCloseTo(NOSE, 2);
  });
});
