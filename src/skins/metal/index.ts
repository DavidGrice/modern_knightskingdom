import '@fontsource/new-rocker/latin-400.css';
import '@fontsource/germania-one/latin-400.css';
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/share-tech-mono/latin-400.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';
import { map } from './map';
import { stones } from './stones';

const skin: Skin = {
  cover,
  stones,
  map,
  faces: ['400 1em "New Rocker"', '400 1em "Germania One"', '500 1em "Chakra Petch"', '400 1em "Share Tech Mono"'],
  light: { above: '#dfe6ff', below: '#6a3b2c', front: '#ffffff', left: '#ff9a4a', right: '#8f7bff' },
  reticle: { ring: 'M0-18L3-8H-3zM0 18L3 8H-3zM-18 0L-8-3V3zM18 0L8-3V3z', dot: 'M-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z' },
};
export default skin;
