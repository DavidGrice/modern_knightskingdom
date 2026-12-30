import '@fontsource/signika/latin-600.css';
import '@fontsource/signika/latin-700.css';
import '@fontsource/hind/latin-500.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';
import { map } from './map';
import { stones } from './stones';

const skin: Skin = {
  cover,
  stones,
  map,
  faces: ['600 1em Signika', '700 1em Signika', '500 1em Hind'],
  light: { above: '#ffffff', below: '#a8d48e', front: '#fffaf0', left: '#9fdcff', right: '#fff0c0' },
  reticle: { ring: 'M-11 0a11 11 0 1 0 22 0a11 11 0 1 0-22 0z', dot: 'M-2.4 0a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0-4.8 0z' },
  dyes: {
    steel: ['#d8ebf5', '#8fb4c8', '#cfe9f5'],
    wood: ['#e9b06a', '#b06a24', '#e2a45a'],
    stone: ['#dfe8ec', '#9fb0b8', '#cbd9df'],
    vert: ['#b9ee74', '#4fa51c', '#a4e65a'],
    or: ['#ffe27a', '#f0a81a', '#ffd95a'],
    gules: ['#ff9d86', '#e23b2a', '#ff8a6a'],
    azure: ['#9fdcfa', '#2a8fd6', '#7fd0f8'],
  },
};
export default skin;
