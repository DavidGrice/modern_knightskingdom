// @vitest-environment happy-dom
// Making a knight: what one picks is what stands at the door, and who sets out in the end; what has yet to be earned is there to
// be seen, but not to be had; and whoever begins a New Game+ brings along what they have learned.
import '@/testing/page';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CLASSES } from '@/game/data/classes';
import { COLOUR_NAMES, LIVERIES, PAINTS } from '@/game/data/colours';
import { CREST_UNLOCKS, unlockCrest } from '@/game/data/crestUnlocks';
import { CREST_OPTIONS, FACE_OPTIONS } from '@/game/data/minifigs';
import { SKILLS, xpForLevel } from '@/game/data/ranks';
import { DIFFICULTIES } from '@/game/difficulty';
import { FRESH_MOSAIC, levelsOf } from '@/game/mosaic/mosaic';
import { ofOldKnight } from '@/game/mosaic/old';
import { consumeNewGamePlus, stageNewGamePlus } from '@/game/ngPlus';
import { currentScreen, useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig } from '@/game/types';
import { MARKS } from '@/lib/marks';
import FrontDoor from '../../door/FrontDoor';
import type { Knight } from '../../door/knight';
import { CALLING_SHOWN } from './callings';
import CreateStack from './CreateStack';

const { stage } = vi.hoisted(() => ({ stage: {} as { knight: Knight } }));
vi.mock('../../door/Hero', () => ({ default: ({ knight }: { knight: Knight }) => { stage.knight = knight; return null; } }));
vi.mock('../../door/Cover', () => ({ default: () => null }));
vi.mock('@/skins/Dressed', () => ({ useSkin: () => ({ light: {} }) }));
vi.mock('@/lib/minifig', async (original) => ({ ...(await original<object>()), loadPalette: async () => Array.from({ length: 256 }, (_, i) => [i, 0, 255 - i]) }));
vi.mock('@/lib/minifigRig', async (original) => ({ ...(await original<object>()), preloadClip: () => {} }));

const app = () => useAppStore.getState(), game = () => useGameStore.getState();
const look = () => stage.knight.look as CharacterConfig;
const open = (page?: string) => { render(h(FrontDoor, { stands: 'stage', children: h(CreateStack) })); if (page) turn(page); };
const turn = (page: string) => fireEvent.click(screen.getByRole('tab', { name: page }));
const page = () => screen.getByRole('tabpanel').getAttribute('aria-label');
const button = (name: RegExp | string) => screen.getByRole<HTMLButtonElement>('button', { name });
const press = (name: RegExp | string) => fireEvent.click(button(name));
const chosen = (group: string) => within(screen.getByRole('region', { name: group })).getAllByRole('button', { pressed: true }).map((tile) => tile.textContent!.trim());
const write = (name: string) => fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: name } });
const setOut = () => { turn('Journey'); press('Take up the road'); };

beforeEach(() => {
  localStorage.clear();
  consumeNewGamePlus();
  useGameStore.setState({ character: null });
  app().resetTo('menu');
  app().push('create');
});

describe('the looks of a new knight', () => {
  it('are those of the first there is, until one picks others', () => {
    open();
    expect(page()).toBe('Looks');
    expect(look()).toEqual({ name: '', headDonor: 'minifigrichardstrong00', bodyDonor: 'minifigrichardstrong00', armColor: 26, handColor: 18, legColor: 38, hipColor: 34, classId: 'wanderer' });
    expect([chosen('Face'), chosen('Crest')]).toEqual([['Square-Jawed'], ['Iron Breastplate']]);
    press('Red Mustache');
    press('Chain of Office');
    expect(look()).toMatchObject({ headDonor: 'minifigjohnmayne00', bodyDonor: 'minifigjohnmayne00' });
    expect([chosen('Face'), chosen('Crest')]).toEqual([['Red Mustache'], ['Chain of Office']]);
    // the upper half of them is what matters here
    expect(stage.knight).toMatchObject({ near: true, weapon: 'fists', shield: false, walks: false });
    turn('Colors');
    expect(stage.knight.near).toBe(false);
    press('Let them walk');
    expect(stage.knight.walks).toBe(true);
    press('Let them stand');
    expect(stage.knight.walks).toBe(false);
  });

  it('are a man\'s or a woman\'s, each with the faces and crests that are theirs', () => {
    open();
    const names = (part: string) => within(screen.getByRole('region', { name: part })).getAllByRole('button').map((tile) => tile.querySelector('b')!.textContent!.trim());
    for (const [name, gender] of [['Female', 'female'], ['Male', 'male']]) {
      fireEvent.click(screen.getByRole('radio', { name }));
      expect(names('Face')).toEqual(FACE_OPTIONS.filter((face) => face.gender === gender).map(({ label }) => label));
      expect(names('Crest')).toEqual(CREST_OPTIONS.filter((crest) => crest.gender === gender).map(({ label }) => label));
      expect([chosen('Face').length, chosen('Crest').length]).toEqual([1, 1]);
      expect(screen.getByRole<HTMLInputElement>('radio', { name }).checked).toBe(true);
    }
  });

  it('have no crest that has yet to be earned: it is there with what it takes, and to be had once that is done', () => {
    for (const { crestId, hint } of CREST_UNLOCKS) {
      const { label, gender } = CREST_OPTIONS.find(({ id }) => id === crestId)!;
      const crest = () => {
        cleanup();
        open();
        fireEvent.click(screen.getByRole('radio', { name: gender === 'male' ? 'Male' : 'Female' }));
        return button(new RegExp(label));
      };
      const locked = crest();
      expect([locked.disabled, locked.querySelector('small')?.textContent], label).toEqual([true, hint]);
      expect(locked.querySelector('.ico .body')?.getAttribute('d')).toBe(MARKS.lock.fill);
      unlockCrest(crestId);
      const earned = crest();
      expect([earned.disabled, earned.querySelector('small'), earned.querySelector('.ico')], label).toEqual([false, null, null]);
      fireEvent.click(earned);
      expect(look().bodyDonor).toBe(crestId);
    }
  });
});

describe('their name', () => {
  it('is as it is written, and whoever gives none is a Wanderer', () => {
    for (const [written, called] of [['Rowan', 'Rowan'], ['  Rowan of the Fells ', 'Rowan of the Fells'], ['', 'Wanderer'], ['   ', 'Wanderer']]) {
      open();
      write(written);
      turn('Journey');
      expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(called);
      press('Take up the road');
      expect(game().character!.name).toBe(called);
      cleanup();
    }
    open();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' })).toMatchObject({ maxLength: 24, placeholder: 'Wanderer' });
  });

  it('is written once one presses Enter, but not while a letter is still being put together', () => {
    open();
    const field = screen.getByRole('textbox', { name: 'Name' });
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(field, { key: 'a' });
    expect(page()).toBe('Looks');
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(page()).toBe('Colors');
  });
});

describe('their colors', () => {
  const LIMBS = [['Arms', 'armColor'], ['Hands', 'handColor'], ['Hips', 'hipColor'], ['Legs', 'legColor']] as const;
  const swatches = () => PAINTS.map((number) => button(COLOUR_NAMES[number]));

  it.each(LIMBS)('of %s are picked by themselves', async (name, limb) => {
    open('Colors');
    fireEvent.click(screen.getByRole('radio', { name }));
    const others = { ...look() };
    for (const number of [30, 150]) {
      press(COLOUR_NAMES[number]);
      expect(look()).toEqual({ ...others, [limb]: number });
      expect(swatches().filter((swatch) => swatch.getAttribute('aria-pressed') === 'true').map((swatch) => swatch.getAttribute('aria-label'))).toEqual([COLOUR_NAMES[number]]);
      expect(screen.getByText(COLOUR_NAMES[number])).toBeTruthy(); // (beside the four, for whoever cannot tell by looking)
    }
    await waitFor(() => expect(button(COLOUR_NAMES[30]).style.getPropertyValue('--c')).toBe('rgb(30 0 225)')); // (as the game has it)
  });

  it('can be put on all four at once, and one sees whose they are', () => {
    open('Colors');
    expect(screen.queryAllByRole('button', { pressed: true }).length).toBe(1); // (the arms' own)
    const worn = () => within(screen.getByRole('region', { name: 'Wear the colors of' })).queryAllByRole('button', { pressed: true }).map((tile) => tile.textContent);
    for (const { name, ...limbs } of LIVERIES) {
      press(name);
      expect(look()).toMatchObject(limbs);
      expect(worn()).toEqual([name]);
    }
    press(COLOUR_NAMES[20]);
    expect(worn()).toEqual([]);
  });
});

describe('their calling', () => {
  it('is any there is, each with what it gives them', () => {
    open('Calling');
    for (const { id, name, desc, passiveDesc, signature } of CLASSES) {
      press(new RegExp(`^${name}`));
      expect(look().classId).toBe(id);
      const learns = signature ? `${SKILLS.find((skill) => skill.id === signature)!.name} +10%` : 'No trade, no ties';
      expect(button(new RegExp(`^${name}`)).querySelector('small')?.textContent).toBe(learns);
      expect(screen.getAllByRole('button', { pressed: true }).map((tile) => tile.querySelector('b')?.textContent)).toEqual([name]);
      const card = screen.getByRole('heading', { level: 3, name }).parentElement!;
      expect(card.textContent).toContain(desc);
      expect(card.textContent).toContain(passiveDesc);
    }
  });

  it('is shown at the door with its tool, which they swing once whenever they take it up, and lay down again', () => {
    expect(Object.keys(CALLING_SHOWN).sort()).toEqual(CLASSES.map(({ id }) => id).sort());
    open('Calling');
    let swings = 0;
    for (const { id, name } of CLASSES) {
      press(new RegExp(`^${name}`));
      const { holds, shield = false } = CALLING_SHOWN[id];
      swings++;
      expect(stage.knight, name).toMatchObject({ weapon: holds, shield, swings: holds === 'fists' ? 0 : swings });
    }
    expect(stage.knight).toMatchObject({ weapon: 'sword', shield: true }); // (the last of them is a knight's Page)
    turn('Journey');
    expect(stage.knight).toMatchObject({ weapon: 'fists', shield: false });
    turn('Calling');
    expect(stage.knight).toMatchObject({ weapon: 'sword', shield: true });
  });
});

describe('setting out', () => {
  it('begins a game with this very knight, as hard as one has chosen', () => {
    for (const { id, label } of DIFFICULTIES) {
      cleanup();
      app().resetTo('menu');
      app().push('create');
      open();
      write('Rowan');
      press('Red Mustache');
      turn('Colors');
      press('Harvest');
      turn('Calling');
      press(/^Angler/);
      turn('Journey');
      expect(screen.getAllByRole('button', { pressed: true }).map((tile) => tile.querySelector('b')!.textContent)).toEqual(['Normal']);
      press(new RegExp(`^${label}`));
      expect(screen.getByText('Angler by calling, with empty hands and a meadow to build on.')).toBeTruthy();
      const made = { ...look() };
      press('Take up the road');
      expect(game().character).toEqual(made);
      expect(made).toMatchObject({ name: 'Rowan', headDonor: 'minifigjohnmayne00', armColor: 60, legColor: 44, classId: 'angler' });
      expect([game().difficulty, currentScreen(app())]).toEqual([id, 'game']);
    }
  });

  it('with a New Game+ they bring along what they have learned, once', () => {
    const xp = { woodcutting: 0, building: 0, combat: xpForLevel(9), farming: 0, mining: 0, smithing: 0, fishing: 0 };
    const mosaic = ofOldKnight(levelsOf(xp), ['combat1', 'combat2']);
    stageNewGamePlus({ xp, mosaic });
    open('Journey');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('A new legend');
    expect(screen.getByText(/All they have learned comes with them/)).toBeTruthy();
    press('Take up the road');
    expect([game().xp.combat, game().mosaic]).toEqual([xpForLevel(9), mosaic]);
    expect(game().skillTree).toEqual(expect.arrayContaining(['combat1', 'combat2']));
    cleanup();

    open('Journey');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your knight');
    expect(screen.queryByText(/All they have learned/)).toBeNull();
    setOut();
    expect([game().xp.combat, game().skillTree, game().mosaic]).toEqual([0, [], FRESH_MOSAIC]);
  });
});

describe('the pages', () => {
  it('follow one another, and one goes back the way one came, by button or with Escape, and in the end leaves', () => {
    open();
    const seen = [page()];
    while (screen.queryByRole('button', { name: 'Next' })) { press('Next'); seen.push(page()); }
    expect(seen).toEqual(['Looks', 'Colors', 'Calling', 'Journey']);
    expect(button('Take up the road').className).toContain('main');
    press('Back');
    expect(page()).toBe('Calling');
    fireEvent.keyDown(window, { code: 'Escape' });
    expect(page()).toBe('Colors');
    press('Back');
    expect([page(), currentScreen(app())]).toEqual(['Looks', 'create']);
    fireEvent.keyDown(window, { code: 'Escape' });
    expect(currentScreen(app())).toBe('menu');
    expect(game().character).toBeNull();
  });

  it('keep what has been picked on the others', () => {
    open();
    write('Rowan');
    press('Eyepatch');
    for (const to of ['Colors', 'Calling', 'Journey', 'Looks']) turn(to);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' }).value).toBe('Rowan');
    expect(chosen('Face')).toEqual(['Eyepatch']);
  });
});

describe('what chance will have', () => {
  it.each([
    ['Male', 'male', ['minifigjohnmayne00', 'minifigrichardstrong00']], ['Female', 'female', ['minifigqueenleonora00']],
  ])('for one who is %s is any face, any crest of theirs and any colors, but neither another name nor what has yet to be earned', (which, theirs, toBeHad) => {
    open();
    write('Rowan');
    fireEvent.click(screen.getByRole('radio', { name: which }));
    const faces = new Set<string>(), crests = new Set<string>();
    for (let i = 0; i < 100; i++) {
      press('Surprise me');
      const { name, headDonor, bodyDonor, armColor, handColor, hipColor, legColor, classId } = look();
      faces.add(headDonor);
      crests.add(bodyDonor);
      expect([name, classId]).toEqual(['Rowan', 'wanderer']);
      const colors = [armColor, handColor, hipColor, legColor];
      expect(colors.filter((number) => !PAINTS.includes(number))).toEqual([]);
      // two paints to a knight, so that they go together, besides bare hands and black hips
      expect(new Set([armColor, legColor, handColor === 18 ? armColor : handColor, hipColor === 38 ? legColor : hipColor]).size).toBeLessThanOrEqual(2);
    }
    expect([...faces].sort()).toEqual(FACE_OPTIONS.filter(({ gender }) => gender === theirs).map(({ id }) => id).sort());
    expect([...crests].sort()).toEqual(toBeHad);
  });

  it('is only colors on their page', () => {
    open();
    press('Black Mane');
    turn('Colors');
    const before = JSON.stringify(look());
    press('Surprise me');
    press('Surprise me');
    expect(look()).toMatchObject({ headDonor: 'minifigcedricbull00', bodyDonor: 'minifigrichardstrong00' });
    expect(JSON.stringify(look())).not.toBe(before);
    for (const to of ['Calling', 'Journey']) { turn(to); expect(screen.queryByRole('button', { name: 'Surprise me' })).toBeNull(); }
  });
});
