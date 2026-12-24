// The game's palette: the original's colours, by their numbers.
import * as THREE from 'three';
import { loadedOnce } from './loadCache';

export type Colours = readonly (readonly [red: number, green: number, blue: number])[];

const load = loadedOnce(async (url): Promise<Colours> => (await (await fetch(url)).json()).colors);
export const loadPalette = (): Promise<Colours> => load('/assets/palette.json');

export function paletteColor(colours: Colours, index: number): THREE.Color {
  const [r, g, b] = colours[index] ?? [200, 200, 200];
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}
