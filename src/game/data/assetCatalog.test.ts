// The catalog of what the original is made of: whole, and told apart. Where each thing is used is written down anew by
// `WRITE_USES=1 npx vitest run src/game/data/assetCatalog.test.ts`, and is not held to here: it follows the game, so that
// whoever builds with a brick need not come here as well.
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { usesNow } from '@/testing/assetUses';
import { modelName, originalName } from '@/lib/modelName';
import { ASSET_USES, CLIP_ASSETS, MODEL_ASSETS, SOUND_ASSETS, SPOKEN_LINES, sizeOf, spareModels } from './assetCatalog';
import MANIFEST from './assetManifest.json';
import MEASURED from './modelSizes.measured.json';

const FILE = 'src/game/data/assetUses.generated.json';

it('has every model of the original, and every one that the game has', () => {
  expect(Object.keys(MODEL_ASSETS)).toHaveLength(264);
  expect(Object.keys(MEASURED).filter((file) => !MODEL_ASSETS[originalName(modelName(file).split('#')[0])])).toEqual([]);
  expect(Object.values(MODEL_ASSETS).flatMap(({ file }) => (file && !(file in MEASURED) ? [file] : []))).toEqual([]);
});

it('calls no two models the same, and knows how large each is', () => {
  const names = Object.values(MODEL_ASSETS).map(({ name }) => name);
  expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  expect(Object.entries(MODEL_ASSETS).filter(([, asset]) => asset.kind !== 'map' && !sizeOf(asset).every((v) => v > 0)).map(([id]) => id)).toEqual([]);
});

it('has every sound, line and animation of the original', () => {
  expect(Object.keys(SOUND_ASSETS)).toEqual(MANIFEST.sounds.map(({ id }) => id));
  expect(Object.keys(SPOKEN_LINES)).toEqual(MANIFEST.voices.map(({ id }) => id));
  expect(Object.keys(CLIP_ASSETS)).toEqual(MANIFEST.anims);
});

it('tells where each is used, and what is still to be had', () => {
  const now = usesNow(), told = `${JSON.stringify(now, null, 1).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, of: string) => `[${of.replace(/\s*\n\s*/g, ' ')}]`)}\n`;
  if (process.env.WRITE_USES) writeFileSync(FILE, told);
  // whatever stands there is something the catalog has
  const written = JSON.parse(readFileSync(FILE, 'utf8')) as typeof ASSET_USES;
  expect(Object.keys(written.models).filter((id) => !MODEL_ASSETS[id])).toEqual([]);
  expect(now.models['06_l233900']).toContain("the First Builders' Field");
  expect(spareModels('roof').length).toBeLessThan(spareModels().length);
});
