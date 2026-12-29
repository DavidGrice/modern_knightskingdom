// How large the original's models are (modelSizes.measured.json): measured here from the files themselves, as the game loads
// them and stands them up, on a machine that has them; and held to on one that has not.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasFile, loadGlb } from '@/testing/assets';
import { boxOf } from '@/testing/measure';
import { modelName } from '@/lib/modelName';
import { standUpright } from '@/lib/obj/standUpright';
import { UNIT } from '@/lib/scale';
import { BUILDABLES, BUILDABLE_BY_ID } from './buildables';
import { LAID, MODELS } from './dressing';
import { laddersTo } from './landBuilds';
import MEASURED from './modelSizes.measured.json';
import { fileOf, urlOf } from './modelSizes';

const URLS = [...new Set([
  ...[...BUILDABLES.map(({ made }) => made), ...Object.values(LAID).map((build) => build()), laddersTo(1).build]
    .flatMap((made) => made?.of.map(({ what }) => urlOf(what)) ?? []),
  ...Object.values(MODELS).map(({ model }) => model),
])].sort();

describe('the models that are built or stand about', () => {
  it('have all been measured, and nothing else', () => {
    expect(Object.keys(MEASURED)).toEqual(URLS.map(fileOf));
    expect(Object.entries(MEASURED).filter(([, size]) => size.length !== 3 || !size.every((v) => v > 0))).toEqual([]);
  });

  it.skipIf(!URLS.every(hasFile))('are as large as they were measured (this machine only)', async () => {
    // to a tenth of a millimetre of the real brick, which has every stud and every plate at a whole number of them
    const lines: string[] = [], off: string[] = [], tenths = (n: number) => Math.round(n * 10) / 10;
    for (const url of URLS) {
      const stood = standUpright(modelName(url), await loadGlb(url)), size = new THREE.Vector3(), quick = new THREE.Vector3();
      boxOf(stood).getSize(size).divideScalar(UNIT);
      lines.push(`  ${JSON.stringify(fileOf(url))}: [${size.toArray().map(tenths).join(', ')}]`);
      // the box a piece is drawn to its height by is no larger than the piece (a box about boxes may be)
      new THREE.Box3().setFromObject(stood).getSize(quick).divideScalar(UNIT);
      if (quick.distanceTo(size) > 0.01) off.push(`${fileOf(url)}: ${quick.toArray()} for ${size.toArray()}`);
    }
    expect(off).toEqual([]);
    await expect(`{\n${lines.join(',\n')}\n}\n`).toMatchFileSnapshot('./modelSizes.measured.json');
  }, 120_000);

  it.skipIf(!URLS.every(hasFile))('have the quintain on a base as large as the ground it takes up, in the middle of it (this machine only)', async () => {
    const { min, max } = boxOf(standUpright('oc6095-2', await loadGlb(urlOf('buildings/oc6095-2'))), 0.1), [w, , d] = BUILDABLE_BY_ID.quintain.size;
    for (const [is, told] of [[min.x, -w / 2], [max.x, w / 2], [min.z, -d / 2], [max.z, d / 2]]) expect(Math.abs(is - told)).toBeLessThan(0.02);
  });
});
