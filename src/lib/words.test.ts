import { expect, it } from 'vitest';
import { aName, capital, counted, inSentence, theName } from './words';
import { KIND_LABEL, foeNamed } from '@/game/data/enemies';

it('a thing takes its article, and a foe with a name of his own none', () => {
  expect(['Iron Bar', 'Halberd', 'axe', 'Oak Plank'].map(aName)).toEqual(['an Iron Bar', 'a Halberd', 'an axe', 'an Oak Plank']);
  expect([foeNamed('bandit'), foeNamed('gilbert'), foeNamed('cedric')]).toEqual([`a ${KIND_LABEL.bandit}`, KIND_LABEL.gilbert, KIND_LABEL.cedric]);
});

it('one is told as one, and any other number as many', () => {
  expect([counted(1, 'second'), counted(0, 'second'), counted(24, 'second'), counted(2, 'wolf', 'wolves')]).toEqual(['1 second', '0 seconds', '24 seconds', '2 wolves']);
});

it('a thing there is one of is "the" thing, unless it belongs to somebody', () => {
  expect(['Defense Catapult', "Richard's Cannon", 'Castle Gate'].map(theName)).toEqual(['the Defense Catapult', "Richard's Cannon", 'the Castle Gate']);
});

it('begins a sentence with a capital, and puts a place within one without', () => {
  expect(['the Reed Wolves', 'Raiders', ''].map(capital)).toEqual(['The Reed Wolves', 'Raiders', '']);
  expect(["The King's Approach", 'Challenge Ground II', 'Theater'].map(inSentence)).toEqual(["the King's Approach", 'Challenge Ground II', 'Theater']);
});
