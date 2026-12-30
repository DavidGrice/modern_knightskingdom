import { expect, it } from 'vitest';
import { aName, capital, counted, inLines, inSentence, listed, noticeTime, spokenName, theName } from './words';
import { KIND_LABEL, foeNamed } from '@/game/data/enemies';

it('a thing takes its article, and a foe with a name of his own none', () => {
  expect(['Iron Bar', 'Halberd', 'axe', 'Oak Plank', 'herbalist'].map(aName)).toEqual(['an Iron Bar', 'a Halberd', 'an axe', 'an Oak Plank', 'an herbalist']);
  expect([foeNamed('bandit'), foeNamed('gilbert'), foeNamed('cedric')]).toEqual([`a ${KIND_LABEL.bandit}`, KIND_LABEL.gilbert, KIND_LABEL.cedric]);
});

it('one is told as one, and any other number as many', () => {
  expect([counted(1, 'second'), counted(0, 'second'), counted(24, 'second'), counted(2, 'wolf', 'wolves')]).toEqual(['1 second', '0 seconds', '24 seconds', '2 wolves']);
});

it('names after one another read as one would say them', () => {
  expect([[], ['Anna'], ['Anna', 'Bram'], ['Anna', 'Bram', 'Cole']].map(listed)).toEqual(['', 'Anna', 'Anna and Bram', 'Anna, Bram and Cole']);
});

it('a long name stands in two lines, cut where the longer of them is shortest', () => {
  expect(["Anna's Hut", 'West Fell', 'Northwoodstand'].map(inLines)).toEqual([["Anna's Hut"], ['West Fell'], ['Northwoodstand']]);
  expect(["The King's Approach", 'Challenge Ground VI', 'The Tourney Grounds', 'The Homestead', "First Builders' Field"].map(inLines))
    .toEqual([["The King's", 'Approach'], ['Challenge', 'Ground VI'], ['The Tourney', 'Grounds'], ['The', 'Homestead'], ['First', "Builders' Field"]]);
  expect(inLines('Honorificabilitudinitatibus')).toEqual(['Honorificabilitudinitatibus']);
});

it('a notice stands for 4.2 seconds, a long one for as long as it takes to read, and none for more than 9', () => {
  expect([0, 70, 100, 150, 400].map((letters) => noticeTime('a'.repeat(letters)))).toEqual([4200, 4200, 6000, 9000, 9000]);
});

it('a thing there is one of is "the" thing, unless it belongs to somebody', () => {
  expect(['Defense Catapult', "Richard's Cannon", 'Castle Gate'].map(theName)).toEqual(['the Defense Catapult', "Richard's Cannon", 'the Castle Gate']);
});

it('a piece is spoken of without saying which of its kind it is', () => {
  expect(['Castle Wall (Plain)', 'Forge', "Richard's Jail"].map(spokenName)).toEqual(['the Castle Wall', 'the Forge', "Richard's Jail"]);
});

it('begins a sentence with a capital, and puts a place within one without', () => {
  expect(['the Reed Wolves', 'Raiders', ''].map(capital)).toEqual(['The Reed Wolves', 'Raiders', '']);
  expect(["The King's Approach", 'Challenge Ground II', 'Theater'].map(inSentence)).toEqual(["the King's Approach", 'Challenge Ground II', 'Theater']);
});
