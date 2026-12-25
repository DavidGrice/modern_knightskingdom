import '@fontsource/unifrakturcook/latin-700.css';
import '@fontsource/almendra/latin-400.css';
import '@fontsource/almendra/latin-700.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';

const skin: Skin = {
  cover,
  faces: ['700 1em UnifrakturCook', '400 1em Almendra', '700 1em Almendra'],
  light: { above: '#fffdf4', below: '#a58a5a', front: '#ffffff', left: '#ffe9b0', right: '#ffe2a0' },
};
export default skin;
