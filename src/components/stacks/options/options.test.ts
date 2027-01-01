// @vitest-environment happy-dom
// The options: every setting there is can be set here, and is kept as it is set; a style is put on as it is pressed; and an
// action gets a new key, or a new button of the pad.
import '@/testing/page';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GAMEPAD_BUTTONS } from '@/game/data/gamepadInput';
import { DEFAULT_KEYBINDS, isRebindListening } from '@/game/data/keybinds';
import { GRAPHICS_PROFILES, VIEW_DISTANCE } from '@/game/graphicsProfiles';
import { currentScreen, useAppStore } from '@/game/store/appStore';
import { SKINS } from '@/skins/rows';
import { useTrial } from '@/skins/worn';
import { framesByHand } from '@/testing/frames';
import { Asking } from '../../ui/kit';
import OptionsStack from './OptionsStack';

/** the styles that have been asked for, each to come or to be lost when the test says so; and the covers painted, each on whose sheet */
const { asked, painted } = vi.hoisted(() => ({ asked: new Map<string, { come: () => void; lose: () => void }>(), painted: [] as string[] }));
vi.mock('@/skins/load', () => ({
  loadSkin: (id: string) => new Promise((come, lose) => { asked.set(id, { come: () => come({ id }), lose: () => lose(new Error('lost on the way')) }); }),
}));
vi.mock('../../door/Cover', () => ({ paintCover: (sheet: HTMLCanvasElement, skin: { id: string }) => { painted.push(`${skin.id} on ${sheet.dataset.skin}`); } }));

const app = () => useAppStore.getState(), settings = () => app().settings;
type Settings = ReturnType<typeof settings>;
const USUAL: Settings = { ...settings(), graphicsQuality: 'balanced' }; // (whatever this machine is thought to be able to do)
const kept = () => JSON.parse(localStorage.getItem('kk_settings')!) as Settings;

const open = (page: string) => {
  render(h(Fragment, null, h(OptionsStack), h(Asking)));
  fireEvent.click(screen.getByRole('tab', { name: page }));
};
const button = (name: RegExp | string) => screen.getByRole<HTMLButtonElement>('button', { name });
const press = (name: RegExp | string) => fireEvent.click(button(name));
const one = (name: string) => screen.getByRole('switch', { name });
const pick = (name: string, option: string) => {
  const it = within(screen.getByRole('radiogroup', { name })).getByRole<HTMLInputElement>('radio', { name: option });
  fireEvent.click(it);
  return it;
};

beforeEach(() => {
  localStorage.clear();
  asked.clear();
  painted.length = 0;
  useAppStore.setState({ settings: USUAL });
  useTrial.setState({ skin: null });
  app().resetTo('menu');
  app().push('options');
});

describe('the options', () => {
  it('open on the sound, with a page for each tab, and close to where one came from', () => {
    render(h(OptionsStack));
    expect(screen.getAllByRole('tab').map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false', 'false']);
    expect(screen.getByRole('tabpanel', { name: 'Sound' })).toBeTruthy();
    const pages = screen.getAllByRole('tab').map((tab) => { fireEvent.click(tab); return screen.getByRole('tabpanel', { name: tab.textContent! }).textContent; });
    expect(new Set(pages).size).toBe(5);
    press('Close');
    expect(currentScreen(app())).toBe('menu');
  });

  /** everything one sets: the page it is on, its name, how it is set, what it says then, and what is kept */
  const ALL: [page: string, name: string, to: number | string | boolean, says: string, keeps: Partial<Settings>][] = [
    ['Sound', 'All sounds', .3, '30%', { masterVolume: .3 }],
    ['Sound', 'Music', .25, '25%', { scoreVolume: .25 }],
    ['Sound', 'Effects', .45, '45%', { sfxVolume: .45 }],
    ['Sound', 'Surroundings', 0, '0%', { musicVolume: 0 }],
    ['Sound', 'Voices in passing', false, 'false', { muteBarks: true }],
    ['Controls', 'Mouse sensitivity', .8, '0.80', { mouseSensitivity: .8 }],
    ['Controls', 'Up and down the other way round', true, 'true', { invertY: true }],
    ['Controls', 'What prompts name', 'Touch', 'Touch', { inputMode: 'touch' }],
    ['Controls', 'Playing with your fingers', 'Two thumbs', 'Two thumbs', { touchLayout: 'two' }],
    ['Controls', 'Length of a day', 20, '20 min', { dayLengthMin: 20 }],
    ['Graphics', 'Quality', 'Ultra', 'Ultra', { graphicsQuality: 'ultra' }],
    ['Graphics', 'Field of view', 90, '90°', { fov: 90 }],
    ['Graphics', 'View distance', 1.2, '120%', { viewDistance: 1.2 }],
    ['Graphics', 'Shadows', false, 'false', { shadows: false }],
    ['Graphics', 'Firelight', 'Low', 'Low', { firelight: 'low' }],
    ['Graphics', 'Smooth edges', 'SMAA', 'SMAA', { aaMode: 'smaa' }],
    ['Graphics', 'Sharp at a slant', '16×', '16×', { anisotropy: 16 }],
    ['Graphics', 'Count the frames', true, 'true', { showFps: true }],
    ['Interface', 'Size', '125%', '125%', { wordSize: 1.25 }],
    ['Interface', 'Stronger contrast', true, 'true', { strongContrast: true }],
    ['Interface', 'Turns with you', false, 'false', { mapTurns: false }],
    ['Interface', 'How far it shows', 'Far', 'Far', { mapReach: 'far' }],
    ['Interface', 'Color-blind friendly', true, 'true', { colorblindMode: true }],
  ];

  it.each(ALL)('%s: "%s" can be set, and is kept', (page, name, to, says, keeps) => {
    open(page);
    if (typeof to === 'string') {
      const it = pick(name, to);
      expect(it.checked && it.closest('label')!.textContent).toBe(says);
    } else if (typeof to === 'number') {
      const slider = screen.getByRole('slider', { name });
      fireEvent.change(slider, { target: { value: String(to) } });
      expect(slider.getAttribute('aria-valuetext')).toBe(says);
    } else {
      expect(one(name).getAttribute('aria-checked')).toBe(String(!to));
      fireEvent.click(one(name));
      expect(one(name).getAttribute('aria-checked')).toBe(says);
    }
    expect(settings()).toMatchObject(keeps);
    expect(kept()).toEqual(settings());
  });

  /** and all there is to it: from where to where a slider goes, which the game has been tried with, and what each choice is */
  it.each<[page: string, name: string, keeps: keyof Settings, reach: [number, number] | Record<string, unknown>]>([
    ['Sound', 'All sounds', 'masterVolume', [0, 1]],
    ['Sound', 'Music', 'scoreVolume', [0, 1]],
    ['Sound', 'Effects', 'sfxVolume', [0, 1]],
    ['Sound', 'Surroundings', 'musicVolume', [0, 1]],
    ['Controls', 'Mouse sensitivity', 'mouseSensitivity', [.1, 1.5]],
    ['Controls', 'What prompts name', 'inputMode', { Automatic: 'auto', Keys: 'keyboard', Gamepad: 'gamepad', Touch: 'touch' }],
    ['Controls', 'Length of a day', 'dayLengthMin', [4, 30]],
    ['Graphics', 'Quality', 'graphicsQuality', { Performance: 'performance', Balanced: 'balanced', Ultra: 'ultra' }],
    ['Graphics', 'Field of view', 'fov', [60, 100]],
    ['Graphics', 'View distance', 'viewDistance', [VIEW_DISTANCE.min, VIEW_DISTANCE.max]],
    ['Graphics', 'Firelight', 'firelight', { Low: 'low', 'No shadows': 'plain', Full: 'full' }],
    ['Graphics', 'Smooth edges', 'aaMode', { Off: 'off', FXAA: 'fxaa', SMAA: 'smaa', SSAA: 'supersample2x' }],
    ['Graphics', 'Sharp at a slant', 'anisotropy', { Off: 1, '2×': 2, '4×': 4, '8×': 8, '16×': 16 }],
    ['Interface', 'Size', 'wordSize', { '85%': .85, '100%': 1, '125%': 1.25, '150%': 1.5 }],
    ['Interface', 'How far it shows', 'mapReach', { Near: 'near', Far: 'far' }],
  ])('%s: "%s" goes as far as it should and no further', (page, name, keeps, reach) => {
    open(page);
    if (Array.isArray(reach)) {
      const { min, max, value } = screen.getByRole<HTMLInputElement>('slider', { name });
      expect([+min, +max, +value]).toEqual([...reach, USUAL[keeps]]);
    } else {
      const names = within(screen.getByRole('radiogroup', { name })).getAllByRole('radio').map((it) => it.closest('label')!.textContent!);
      expect(Object.fromEntries(names.map((option) => { pick(name, option); return [option, settings()[keeps]]; }))).toEqual(reach);
    }
  });

  it('leave nothing out that the game keeps', () => {
    const here = ALL.flatMap(([, , , , keeps]) => Object.keys(keeps));
    expect([...here, 'uiTheme', 'keybinds', 'gamepadButtons'].sort()).toEqual(Object.keys(USUAL).sort());
  });

  it('bring the shadows and the view of a quality with it, and each can be changed after', () => {
    open('Graphics');
    pick('Quality', 'Performance');
    expect(settings()).toMatchObject({ graphicsQuality: 'performance', shadows: false, viewDistance: GRAPHICS_PROFILES.performance.viewDistanceDefault });
    expect(screen.getByText(GRAPHICS_PROFILES.performance.blurb)).toBeTruthy();
    fireEvent.click(one('Shadows'));
    expect(settings()).toMatchObject({ graphicsQuality: 'performance', shadows: true });
    pick('Quality', 'Ultra');
    expect(settings()).toMatchObject({ shadows: true, viewDistance: GRAPHICS_PROFILES.ultra.viewDistanceDefault });
  });

  it('say that fires throw shadows only while there are any', () => {
    open('Graphics');
    const said = () => !!screen.queryByText(/only while Shadows are on/);
    expect(said()).toBe(false);
    fireEvent.click(one('Shadows'));
    expect(said()).toBe(true);
    pick('Firelight', 'No shadows');
    expect(said()).toBe(false);
  });

  it('warn of the finest edges beside the quickest picture, and only then', () => {
    open('Graphics');
    const warned = () => !!screen.queryByText(/That is a lot beside Performance/);
    pick('Smooth edges', 'SSAA');
    expect(warned()).toBe(false);
    pick('Quality', 'Performance');
    expect(warned()).toBe(true);
    pick('Smooth edges', 'FXAA');
    expect(warned()).toBe(false);
  });

  it('name the key that the large map has now', () => {
    app().setKeybind('minimap', 'KeyZ');
    open('Interface');
    expect(screen.getByText(/^All of the land is on the large map/).textContent).toBe('All of the land is on the large map: press Z in the game.');
  });
});

describe('the shelf of styles', () => {
  const come = (id: string) => act(async () => { asked.get(id)!.come(); });
  const lose = (id: string) => act(async () => { asked.get(id)!.lose(); });
  const worn = () => screen.getAllByRole('button', { pressed: true }).map((tile) => tile.querySelector('b')!.textContent);

  it('has all of them, each in its own letters, and on its own cover once that is there', async () => {
    open('Interface');
    const on = (part: string) => within(screen.getByRole('region', { name: part })).getAllByRole('button').map((tile) => {
      const name = tile.querySelector('b')!;
      expect(SKINS.find(({ id }) => id === name.dataset.skin)!.name).toBe(name.textContent);
      return name.dataset.skin;
    });
    expect(on('Style')).toEqual(SKINS.map(({ id }) => id));
    expect(painted).toEqual([]);
    await come('vellum');
    await come('metal');
    expect(painted).toEqual(['vellum on vellum', 'metal on metal']);
  });

  it('puts on the one that is pressed, as soon as it is there, and keeps it', async () => {
    open('Interface');
    expect(worn()).toEqual(['Aero Glass Realm']);
    press(/^Metalheart Forge/);
    expect(worn()).toEqual(['Aero Glass Realm']);
    await come('metal');
    expect(worn()).toEqual(['Metalheart Forge']);
    expect(kept().uiTheme).toBe('metal');
    press(/^Illuminated Vellum/);
    await come('vellum');
    expect(worn()).toEqual(['Illuminated Vellum']);
    expect(kept().uiTheme).toBe('vellum');
  });

  it('says so if one cannot be fetched, and asks for it again when it is pressed', async () => {
    open('Interface');
    const tile = button(/^Master Builder/), { blurb } = SKINS.find(({ id }) => id === 'brick')!;
    expect(tile.textContent).toContain(blurb);
    await lose('brick');
    expect(tile.textContent).toContain('It could not be fetched. Press to try again.');
    expect(tile.textContent).not.toContain(blurb);
    fireEvent.click(tile);
    await lose('brick'); // (no luck)
    expect(tile.textContent).toContain('It could not be fetched.');
    expect(worn()).toEqual(['Aero Glass Realm']);
    fireEvent.click(tile);
    await come('brick');
    expect(worn()).toEqual(['Master Builder']);
    expect(tile.textContent).toContain(blurb);
    await come('brick'); // (it is asked for once more, for its cover)
    expect(painted).toEqual(['brick on brick']);
  });

  it('is told of no style that comes after it has gone', async () => {
    open('Interface');
    fireEvent.click(screen.getByRole('tab', { name: 'Sound' }));
    await come('metal');
    expect(painted).toEqual([]);
  });
});

describe('the keys', () => {
  const hit = (code: string, more: object = {}) => fireEvent.keyDown(window, { code, key: code, ...more });
  const reset = async (what: string, answer: string) => {
    press(`Reset ${what}`);
    fireEvent.click(within(screen.getByRole('dialog', { name: `The usual ${what} again?` })).getByRole('button', { name: answer }));
    await act(async () => {});
  };

  it('are changed one at a time: pressed, one waits for the next key', () => {
    open('Keys');
    press('Jump Space');
    expect(button('Jump Press a key').className).toContain('on');
    expect(isRebindListening()).toBe(true); // (nobody else takes it for their own)
    expect(hit('KeyZ')).toBe(false); // (nor does the page)
    expect(settings().keybinds).toEqual({ ...DEFAULT_KEYBINDS, jump: 'KeyZ' });
    expect(button('Jump Z').className).not.toContain('on');
    expect(isRebindListening()).toBe(false);
    hit('KeyY');
    expect(settings().keybinds.jump).toBe('KeyZ');

    press('Jump Z');
    press('Interact E');
    expect(screen.getAllByText('Press a key')).toHaveLength(1);
    hit('KeyU');
    expect(settings().keybinds).toEqual({ ...DEFAULT_KEYBINDS, jump: 'KeyZ', interact: 'KeyU' });
  });

  it('stay as they are if the key is pressed once more, at Escape, or when one goes elsewhere', () => {
    open('Keys');
    press('Jump Space');
    press('Jump Press a key');
    expect(isRebindListening()).toBe(false);
    hit('KeyZ');
    press('Jump Space');
    hit('Escape');
    expect(currentScreen(app())).toBe('options');
    press('Jump Space');
    pick('Device', 'Gamepad');
    expect(isRebindListening()).toBe(false);
    hit('KeyZ');
    expect(settings().keybinds).toEqual(DEFAULT_KEYBINDS);
    hit('Escape');
    expect(currentScreen(app())).toBe('menu');
  });

  it('are not taken from a key that is still held down, and the one that is taken presses nothing as it comes up', () => {
    open('Keys');
    press('Jump Space');
    hit('Enter', { repeat: true });
    expect(button('Jump Press a key')).toBeTruthy();
    hit('Space');
    expect(button('Jump Space')).toBeTruthy();
    expect(fireEvent.keyUp(window, { code: 'Space' })).toBe(false);
    expect(fireEvent.keyUp(window, { code: 'Space' })).toBe(true);
  });

  it('say which others are the same', () => {
    open('Keys');
    expect(screen.queryByText(/^Also/)).toBeNull();
    press('Jump Space');
    hit('KeyE');
    expect(button('Jump E').closest('.ui-set')!.textContent).toContain('Also Interact');
    expect(button('Interact E').closest('.ui-set')!.textContent).toContain('Also Jump');
    expect(screen.getAllByText(/^Also/)).toHaveLength(2);
  });

  it('are put back as they were, once one has said so', async () => {
    open('Keys');
    expect(button('Reset keys').disabled).toBe(true);
    app().setGamepadButton('jump', 6);
    act(() => app().setKeybind('jump', 'KeyZ'));
    expect(button('Reset keys').disabled).toBe(false);
    await reset('keys', 'Go back');
    expect(settings().keybinds.jump).toBe('KeyZ');
    await reset('keys', 'Put them back');
    expect(settings()).toMatchObject({ keybinds: DEFAULT_KEYBINDS, gamepadButtons: { jump: 6 } });
    expect(button('Reset keys').disabled).toBe(true);
    pick('Device', 'Gamepad');
    await reset('buttons', 'Put them back');
    expect(settings().gamepadButtons).toEqual(DEFAULT_GAMEPAD_BUTTONS);
    expect(button('Reset buttons').disabled).toBe(true);
  });

  describe('of a pad', () => {
    let held: number[];
    const { later, waiting } = framesByHand();
    const frame = (...pressed: number[]) => { held = pressed; later(); };

    beforeEach(() => {
      held = [];
      Object.assign(navigator, { getGamepads: () => [{ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.includes(i) })) }] });
    });
    afterEach(() => { delete (navigator as { getGamepads?: unknown }).getGamepads; });

    it('are changed the same way, but for those that walk', () => {
      open('Keys');
      pick('Device', 'Gamepad');
      press(/^Jump /);
      frame();
      frame(12, 15); // (the d-pad)
      expect(button('Jump Press a button')).toBeTruthy();
      hit('KeyZ'); // (nor is it a key)
      expect(button('Jump Press a button')).toBeTruthy();
      frame(14, 6);
      expect(settings()).toMatchObject({ gamepadButtons: { ...DEFAULT_GAMEPAD_BUTTONS, jump: 6 }, keybinds: DEFAULT_KEYBINDS });
      expect(button(/^Jump /).className).not.toContain('on');
      expect(waiting()).toBe(0); // (nobody looks at it any more)
    });

    it('stay as they are at Escape, and without a pad', () => {
      open('Keys');
      pick('Device', 'Gamepad');
      press(/^Jump /);
      hit('Escape');
      expect(waiting()).toBe(0);
      expect(currentScreen(app())).toBe('options');
      Object.assign(navigator, { getGamepads: () => [null, null] });
      press(/^Jump /);
      frame(6);
      expect(button('Jump Press a button')).toBeTruthy();
      expect(settings().gamepadButtons).toEqual(DEFAULT_GAMEPAD_BUTTONS);
    });
  });
});
