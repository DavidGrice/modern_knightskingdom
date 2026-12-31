// Everything the original game is made of, and what each thing is: its 264 models, the pictures on them, its sounds, its spoken lines
// and its animations (docs/rules/assets.md).
//
//   assetCatalog.json          what each one is, written by hand: a name, a kind, words to find it by, and how sure that is
//   assetUses.generated.json   where the game uses it, read from the code by
//                              `WRITE_USES=1 npx vitest run src/game/data/assetCatalog.test.ts`
//
// It is for whoever makes something new, not for the running game: nothing that is played reads it.
import CATALOG from './assetCatalog.json';
import USES from './assetUses.generated.json';
import { measured, type ModelFile, type Size } from './modelSizes';

/** How a thing's name is known, where nobody has seen it or could tell for certain:
 *  'file'   by what its own file calls it
 *  'model'  a picture, by the model it is on
 *  'guess'  by what is said or done around it */
export type Sure = 'file' | 'model' | 'guess';

interface Known { name: string; kind: string; sure?: Sure }

export interface ModelAsset extends Known {
  /** words to look for it by: what it is good for ("roof", "window"), whose it is ("royal", "bull"), "moves" */
  tags: readonly string[];
  /** what the original's own list has it under */
  was: string;
  /** the number of the real brick, which its file is called by */
  part?: string;
  /** the number of the real set that it is of (setPlans.measured.json) */
  set?: string;
  /** where the game has it, if it is one of those that are measured (modelSizes.ts) */
  file?: string;
  /** how large it is as it lies in its file, if it is not */
  size?: readonly number[];
  note?: string;
}
export interface PictureAsset extends Known { /** how many models it is on */ on: number }
export interface SoundAsset extends Known { /** whose voice it is */ who?: string }
export interface SpokenLine { who: string; sure?: Sure }

export const MODEL_ASSETS = CATALOG.models as Readonly<Record<string, ModelAsset>>;
export const PICTURE_ASSETS = CATALOG.textures as Readonly<Record<string, PictureAsset>>;
export const SOUND_ASSETS = CATALOG.sounds as Readonly<Record<string, SoundAsset>>;
/** who speaks each of the original's lines; the words are in assetManifest.json */
export const SPOKEN_LINES = CATALOG.lines as Readonly<Record<string, SpokenLine>>;
export const CLIP_ASSETS = CATALOG.anims as Readonly<Record<string, Known>>;

/** what is used, and where, in plain words. A thing that is not in here is used nowhere. */
export interface AssetUses {
  models: Readonly<Record<string, readonly string[]>>;
  sounds: readonly string[];
  anims: readonly string[];
}
export const ASSET_USES: AssetUses = USES;

/** a brick that the building list offers by itself, and that nothing in the game is built of yet */
export const ALONE = 'the building list, as a single brick';

/** how large a model is, in studs, plates and studs */
export function sizeOf({ file, size = [0, 0, 0] }: ModelAsset): Size {
  const [w, h, d] = file ? measured(file as ModelFile) : size;
  return [w / 8, h / 3.2, d / 8];
}

/** The models of a kind, or with a word to find them by, that the game makes nothing of yet: what is still to be had */
export const spareModels = (word?: string): string[] => Object.entries(MODEL_ASSETS)
  .filter(([id, { kind, tags }]) => (!word || kind === word || tags.includes(word)) && !(ASSET_USES.models[id] ?? []).some((use) => use !== ALONE))
  .map(([id]) => id);
