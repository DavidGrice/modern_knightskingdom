import '@fontsource/grenze-gotisch/latin-600.css';
import '@fontsource/grenze/latin-500.css';
import '@fontsource/grenze/latin-600.css';
import '@fontsource/grenze/latin-700.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';

const skin: Skin = {
  cover,
  faces: ['600 1em "Grenze Gotisch"', '500 1em Grenze', '600 1em Grenze', '700 1em Grenze'],
  light: { above: '#cfd6ff', below: '#3a2a5c', front: '#fff4e0', left: '#ff8a78', right: '#86a8ff' },
};
export default skin;
