// How the player is spoken to while they play: in plain sentences, with a drawn mark where there is to be a picture.
import { join } from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAMPAIGN } from '@/game/data/campaign';
import { QUESTS } from '@/game/data/quests';
import { TRIALS } from '@/game/trials';
import { stringsIn } from '@/testing/strings';

const HERE = import.meta.dirname, GAME = join(HERE, '../../game');
/** what the prompts say, what is offered, the banner, the card; and all that is made of the kit's parts here */
const TOLD = [
  ...['interaction/findTarget.ts', 'interaction/performAction.ts', 'offers.ts'].map((file) => join(GAME, file)),
  ...['eventWords.ts', 'taskWords.ts', ...readdirSync(HERE, { recursive: true, encoding: 'utf8' }).filter((file) => (
    /^abilities.*(?<!\.test)\.tsx?$/.test(file) || (file.endsWith('.tsx') && /from '[^']*\/kit'/.test(readFileSync(join(HERE, file), 'utf8')))
  ))].map((file) => join(HERE, file)),
];
/** a long dash, a curled apostrophe or quotation mark, and an emoji */
const SLIP = /[—–‘’“”]|(?![©®™])\p{Extended_Pictographic}/u;

describe('what is said while one plays', () => {
  it('has no long dash in it, no curled apostrophe and no emoji', () => {
    expect(TOLD.length).toBeGreaterThan(9);
    const slips = TOLD.flatMap((file) => stringsIn(file).filter(({ text }) => SLIP.test(text)).map(({ text, line }) => `${file.slice(GAME.length - 4)}:${line} ${text}`));
    expect(slips).toEqual([]);
  });

  it('nor have the tasks that the card names, or the trials that are offered', () => {
    const tasks = [
      ...QUESTS.flatMap(({ name, objectives }) => [name, ...objectives.map(({ label }) => label)]),
      ...Object.values(CAMPAIGN).flatMap(({ name, steps }) => [name, ...steps.map(({ objective }) => objective)]),
      ...Object.values(TRIALS).flatMap(({ words, more }) => [words, more]),
    ];
    expect(tasks.length).toBeGreaterThan(80);
    expect(tasks.filter((words) => SLIP.test(words))).toEqual([]);
  });
});
