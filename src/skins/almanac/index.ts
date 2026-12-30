import '@fontsource/cinzel-decorative/latin-700.css';
import '@fontsource/cormorant-upright/latin-700.css';
import '@fontsource/cormorant/latin-700.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';
import { map } from './map';
import { stones } from './stones';

const skin: Skin = {
  cover,
  stones,
  map,
  faces: ['700 1em "Cinzel Decorative"', '700 1em "Cormorant Upright"', '700 1em Cormorant'],
  light: { above: '#cfc6ff', below: '#6a2f66', front: '#fff1d6', left: '#ffcb70', right: '#a884ff' },
  reticle: { ring: 'M0-16L2.6-2.6 16 0 2.6 2.6 0 16-2.6 2.6-16 0-2.6-2.6z', dot: 'M-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0z' },
};
export default skin;
