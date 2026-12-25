import '@fontsource/cinzel-decorative/latin-700.css';
import '@fontsource/cormorant-upright/latin-700.css';
import '@fontsource/cormorant/latin-700.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';

const skin: Skin = {
  cover,
  faces: ['700 1em "Cinzel Decorative"', '700 1em "Cormorant Upright"', '700 1em Cormorant'],
  light: { above: '#cfc6ff', below: '#6a2f66', front: '#fff1d6', left: '#ffcb70', right: '#a884ff' },
};
export default skin;
