// How the game speaks to the player outside of its windows (what is made of the kit is held to the same by
// components/hud/words.test.ts; the older windows wait for their new look):
// notices, errands, cries, places, descriptions. Plain sentences: no long dash, one kind of apostrophe; and an errand says what
// is counted.
import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stringsIn } from '@/testing/strings';
import { CAMPAIGN } from './data/campaign';
import { CULTIVATED_PLOTS } from './data/cultivatedPlots';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { EXTRA_SIDE_QUESTS } from './data/allegianceQuests';
import { GUILD_QUESTS, NPC_BY_ID, sideQuestsOf, type SideQuestDef } from './data/npcs';

const SRC = join(import.meta.dirname, '..');
/** where a word that the player sees is written, but for the windows */
const SPOKEN = ['game', 'ai', 'components/build', 'components/character', 'components/combat', 'components/fps', 'components/world'];
/** what no player reads, or what is not ours to change */
const APART: Record<string, string> = {
  'ai/debug/AIDebugOverlay.tsx': 'the tools of who makes the game',
  'components/world/Grounds.tsx': 'a warning for the console',
  'components/world/PostProcessing.tsx': 'a warning for the console',
  'game/barks.ts': "the original's own voices, word for word",
  'game/data/campaign.ts': "the original's own voices, word for word",
  'game/data/terrainRegions.ts': 'notes on the lay of the land',
  'game/data/validate.ts': 'what is wrong with the data, told to who writes it',
  'game/data/world.ts': 'notes on the lay of the land',
  'game/nav/registry.ts': 'an error thrown',
  'game/navTerrain.ts': 'an error thrown',
};
/** a long dash, a curled apostrophe or quotation mark */
const SLIP = /[—–‘’“”]/;

describe('what the game tells the player', () => {
  const files = SPOKEN.flatMap((dir) => readdirSync(join(SRC, dir), { recursive: true, encoding: 'utf8' }).map((file) => join(SRC, dir, file)))
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file)).concat(['eventWords.ts', 'taskWords.ts'].map((file) => join(SRC, 'components/hud', file)));
  const slips = (file: string) => stringsIn(file).filter(({ text }) => SLIP.test(text));
  const named = (file: string) => relative(SRC, file).replaceAll('\\', '/');

  it('has no long dash in it, and only the straight apostrophe', () => {
    expect(files.length).toBeGreaterThan(300);
    expect(files.filter((file) => !(named(file) in APART)).flatMap((file) => slips(file).map(({ text, line }) => `${named(file)}:${line} ${text}`))).toEqual([]);
  });

  it('but for the few files that are apart, each of which still has one', () => {
    expect(files.filter((file) => slips(file).length).map(named).sort()).toEqual(Object.keys(APART).sort());
  });
});

describe('what is made elsewhere and read here', () => {
  it('the names of the plots, and what is planted there', () => {
    const told = CULTIVATED_PLOTS.flatMap(({ name, plantHint }) => [name, plantHint]);
    expect(told.length).toBeGreaterThan(3);
    expect(told.filter((words) => SLIP.test(words))).toEqual([]);
  });
});

describe('what is to be done at a challenge ground', () => {
  it("is said in the game's own words, though the voices round it are the original's", () => {
    const asked = Object.values(CAMPAIGN).flatMap(({ steps }) => steps.map(({ objective }) => objective));
    expect(asked.length).toBeGreaterThan(40);
    expect(asked.filter((words) => SLIP.test(words))).toEqual([]);
  });
});

describe('an errand', () => {
  const givers = new Set([...Object.keys(NPC_BY_ID), ...Object.keys(GUILD_QUESTS), ...Object.keys(EXTRA_SIDE_QUESTS), 'cedric']);
  const errands = [...givers].flatMap((giver) => sideQuestsOf(giver));
  /** what the player does that counts, by what it is counted in: goods from the stores do not count, nor bought ones */
  const COUNTED: Record<string, RegExp> = {
    wood: /^Chop .*\blogs?\b/, stone: /^Mine .*\bstone\b/, iron_ore: /^Mine .*\biron ore\b/, wheat: /^Harvest .*\bwheat\b/, fish: /^Catch .*\bfish\b/, herb: /^Pick .*\bherbs\b/,
    flowers: /^Chop trees to find .*\bwildflowers\b/, gold: /^Let your merchants earn .*\bgold\b/,
    plank: /^Make .*\bplanks?\b/, iron_bar: /^Smelt .*\biron bars?\b/, cooked_fish: /^Cook .*\bfish\b/, fish_stew: /^Cook .*\bpots? of Fisherman's Stew\b/,
    bread: /^Bake .*\bloaves of bread\b/, sword: /^Make a Knight Sword\b/, crossbow: /^Make a crossbow\b/,
    fence: /^Build .*\bwooden fences?\b/, tower: /^Build .*\bwatch tower\b/, torch: /^Build .*\btorch(es)?\b/, banner: /^Build .*\bWar Banners?\b/,
    flowerbed: /^Plant .*\bflower beds?\b/, barrel: /^Build .*\bbarrels?\b/,
    any: /^Defeat .*\bfoes\b/, bandit: /^Defeat .*\bbandits\b/, skeleton: /^Defeat .*\bskeletons\b/, royal: /^Defeat .*\broyal knights\b/,
    fishingField: /^Wear a shield whose field of fishing counts\b/, keepGate: /^Lay .*\bstones of the gate in your picture of the Keep on the Hill$/,
    cedricsBanner: /^Take down .*\bbanner\b.*\bat the Rival Castle$/, sunkenRose: /^Draw the rose .*\bof the Sealed Crypt$/,
    clasps: /^Close a clasp on the floor of your great hall$/, patterns: /^Wear a shield with .*\bpatterns on it$/,
  };
  const DONE: Partial<Record<SideQuestDef['kind'], RegExp>> = {
    joust: /^Land .*\bhits with the lance when you joust\b/, duel: /^Win .*\bduels\b.*\bPrincess Storm\b/,
    caravan: /^Send a trade caravan safely from one of your settlements to another$/, defend: /^Wait at your settlement .* at night and beat the raiders$/,
  };

  it('says what counts, how many of it, and no more than that', () => {
    expect(errands.length).toBeGreaterThan(90);
    const wrong = errands.filter(({ kind, target, need, label }) =>
      (need > 1 ? !label.includes(` ${need} `) : /\d/.test(label))
      || !(DONE[kind] ?? COUNTED[target])?.test(label)
      || /[.,;:!]/.test(label) || label.length > 72);
    expect(wrong.map(({ id, kind, target, need, label }) => `${id} (${kind} ${need} ${target}): ${label}`)).toEqual([]);
  });

  it('that goes somewhere else names the place', () => {
    const away = errands.filter(({ kind }) => kind === 'deliver' || kind === 'defend');
    expect(away.length).toBeGreaterThan(6);
    for (const { label, kind, target, deliverTo } of away) {
      expect(label).toContain(WORLD_DESTINATION_BY_ID[kind === 'defend' ? target : deliverTo!].name.replace(/^The /, 'the '));
    }
  });
});
