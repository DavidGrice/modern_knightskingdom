import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/nunito/latin-700.css';
import './skin.css';
import type { Skin } from '../skin';
import { cover } from './cover';
import { map } from './map';
import { stones } from './stones';

const skin: Skin = {
  cover,
  stones,
  map,
  faces: ['400 1em "Lilita One"', '700 1em "Baloo 2"', '700 1em Nunito'],
  light: { above: '#ffffff', below: '#a9c8a4', front: '#ffffff', left: '#fff2bd', right: '#d2ecff' },
  reticle: { ring: 'M-11 0a11 11 0 1 0 22 0a11 11 0 1 0-22 0z', dot: 'M-2.8 0a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0z' },
};
export default skin;
