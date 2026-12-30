import '@fontsource/unifrakturcook/latin-700.css';
import '@fontsource/almendra/latin-400.css';
import '@fontsource/almendra/latin-700.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';
import { map } from './map';
import { stones } from './stones';

const skin: Skin = {
  cover,
  stones,
  map,
  faces: ['700 1em UnifrakturCook', '400 1em Almendra', '700 1em Almendra'],
  light: { above: '#fffdf4', below: '#a58a5a', front: '#ffffff', left: '#ffe9b0', right: '#ffe2a0' },
  reticle: { ring: 'M0-15C2-8 8-2 15 0C8 2 2 8 0 15C-2 8-8 2-15 0C-8-2-2-8 0-15z', dot: 'M-1.8 0a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0z' },
};
export default skin;
