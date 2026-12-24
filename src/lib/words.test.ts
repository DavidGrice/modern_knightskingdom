import { expect, it } from 'vitest';
import { aName } from './words';
import { KIND_LABEL, foeNamed } from '@/game/data/enemies';

it('a thing takes its article, and a foe with a name of his own none', () => {
  expect(['Iron Bar', 'Halberd', 'axe', 'Oak Plank'].map(aName)).toEqual(['an Iron Bar', 'a Halberd', 'an axe', 'an Oak Plank']);
  expect([foeNamed('bandit'), foeNamed('gilbert'), foeNamed('cedric')]).toEqual([`a ${KIND_LABEL.bandit}`, KIND_LABEL.gilbert, KIND_LABEL.cedric]);
});
