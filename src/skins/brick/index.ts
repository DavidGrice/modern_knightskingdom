import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/nunito/latin-700.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';

const skin: Skin = {
  cover,
  faces: ['400 1em "Lilita One"', '700 1em "Baloo 2"', '700 1em Nunito'],
  light: { above: '#ffffff', below: '#a9c8a4', front: '#ffffff', left: '#fff2bd', right: '#d2ecff' },
};
export default skin;
