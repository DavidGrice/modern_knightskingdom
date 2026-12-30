import '@fontsource/im-fell-double-pica-sc/latin-400.css';
import '@fontsource/goudy-bookletter-1911/latin-400.css';
import '@fontsource/caudex/latin-700.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';
import { map } from './map';
import { stones } from './stones';

const skin: Skin = {
  cover,
  stones,
  map,
  faces: ['400 1em "IM Fell Double Pica SC"', '400 1em "Goudy Bookletter 1911"', '700 1em Caudex'],
  light: { above: '#fff3df', below: '#6b3c1e', front: '#fffaf0', left: '#ffc98a', right: '#ffb066' },
  reticle: { ring: 'M-15 0h7M15 0h-7M0-15v7M0 15v-7', dot: 'M-1.8 0a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0z' },
};
export default skin;
