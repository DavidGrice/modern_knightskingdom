import '@fontsource/im-fell-double-pica-sc/latin-400.css';
import '@fontsource/goudy-bookletter-1911/latin-400.css';
import '@fontsource/caudex/latin-700.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';

const skin: Skin = {
  cover,
  faces: ['400 1em "IM Fell Double Pica SC"', '400 1em "Goudy Bookletter 1911"', '700 1em Caudex'],
  light: { above: '#fff3df', below: '#6b3c1e', front: '#fffaf0', left: '#ffc98a', right: '#ffb066' },
};
export default skin;
