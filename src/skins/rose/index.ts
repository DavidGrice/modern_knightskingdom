import '@fontsource/grenze-gotisch/latin-600.css';
import '@fontsource/grenze/latin-500.css';
import '@fontsource/grenze/latin-600.css';
import '@fontsource/grenze/latin-700.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';
import { map } from './map';
import { stones } from './stones';

const skin: Skin = {
  cover,
  stones,
  map,
  faces: ['600 1em "Grenze Gotisch"', '500 1em Grenze', '600 1em Grenze', '700 1em Grenze'],
  light: { above: '#cfd6ff', below: '#3a2a5c', front: '#fff4e0', left: '#ff8a78', right: '#86a8ff' },
  reticle: { ring: 'M0-14a7 7 0 0 1 6 8a7 7 0 0 1 8 6a7 7 0 0 1-8 6a7 7 0 0 1-6 8a7 7 0 0 1-6-8a7 7 0 0 1-8-6a7 7 0 0 1 8-6a7 7 0 0 1 6-8z', dot: 'M-2.2 0a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0z' },
};
export default skin;
