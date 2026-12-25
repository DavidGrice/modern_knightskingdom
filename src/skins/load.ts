import { loadedOnce } from '@/lib/loadCache';
import type { Skin } from './skin';
import type { SkinId } from './rows';

/** Each style's folder: its stylesheet, typefaces, ornaments and painters come over the line only when it is worn. */
const FOLDERS: Record<SkinId, () => Promise<{ default: Skin }>> = {
  glass: () => import('./glass'),
  metal: () => import('./metal'),
  chrome: () => import('./chrome'),
  leather: () => import('./leather'),
  vellum: () => import('./vellum'),
  rose: () => import('./rose'),
  brick: () => import('./brick'),
  almanac: () => import('./almanac'),
};

/** how long the screen waits for a style's typefaces (ms): words must not jump from one face into another as it opens, but
 *  a face that does not come must not keep it shut either */
const PATIENCE = 1500;

/** (kept here, or the browser would let go of them) */
const pictures: HTMLImageElement[] = [];

/** Fetches the pictures that a style's sheet names, frames and ornaments, before they are needed: a window would open without
 *  its frame otherwise, the first time. (The browser writes an address in quotes, or as it stood in the sheet where the
 *  value has a `var(…)` in it or is itself one. What begins with # is a dye of the page's own: Dressed.tsx.) */
function fetchPictures(id: SkinId) {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
  const sheet = rules.map(({ cssText }) => cssText).filter((text) => text.includes(`[data-skin="${id}"]`)).join();
  const urls = new Set([...sheet.matchAll(/url\(["']?([^"'#)][^"')]*)/g)].map(([, url]) => url));
  for (const url of urls) pictures.push(Object.assign(new Image(), { src: url }));
}

/** A style, ready to be worn: its stylesheet is there, and its typefaces if they came in time. */
export const loadSkin = loadedOnce(async (id: SkinId): Promise<Skin> => {
  const { default: skin } = await FOLDERS[id]();
  fetchPictures(id);
  await Promise.race([
    Promise.allSettled(skin.faces.map((face) => document.fonts.load(face))),
    new Promise((resolve) => setTimeout(resolve, PATIENCE)),
  ]);
  return skin;
});
