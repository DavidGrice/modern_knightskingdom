import '@fontsource/new-rocker/latin-400.css';
import '@fontsource/germania-one/latin-400.css';
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/share-tech-mono/latin-400.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';

const skin: Skin = {
  cover,
  faces: ['400 1em "New Rocker"', '400 1em "Germania One"', '500 1em "Chakra Petch"', '400 1em "Share Tech Mono"'],
  light: { above: '#dfe6ff', below: '#6a3b2c', front: '#ffffff', left: '#ff9a4a', right: '#8f7bff' },
};
export default skin;
