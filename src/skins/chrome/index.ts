import '@fontsource/michroma/latin-400.css';
import '@fontsource/exo-2/latin-600.css';
import '@fontsource/exo-2/latin-700.css';
import '@fontsource/dotgothic16/latin-400.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';

const skin: Skin = {
  cover,
  faces: ['400 1em Michroma', '600 1em "Exo 2"', '700 1em "Exo 2"', '400 1em DotGothic16'],
  light: { above: '#ffffff', below: '#b9cad3', front: '#ffffff', left: '#d6f4ff', right: '#e4ffc0' },
};
export default skin;
