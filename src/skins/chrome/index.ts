import '@fontsource/michroma/latin-400.css';
import '@fontsource/exo-2/latin-600.css';
import '@fontsource/exo-2/latin-700.css';
import '@fontsource/dotgothic16/latin-400.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';
import { map } from './map';
import { stones } from './stones';

const skin: Skin = {
  cover,
  stones,
  map,
  faces: ['400 1em Michroma', '600 1em "Exo 2"', '700 1em "Exo 2"', '400 1em DotGothic16'],
  light: { above: '#ffffff', below: '#b9cad3', front: '#ffffff', left: '#d6f4ff', right: '#e4ffc0' },
  reticle: { ring: 'M12.4 4A13 13 0 0 1 4 12.4M-4 12.4A13 13 0 0 1 -12.4 4M-12.4 -4A13 13 0 0 1 -4 -12.4M4 -12.4A13 13 0 0 1 12.4 -4', dot: 'M-2.6 0a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0z' },
};
export default skin;
