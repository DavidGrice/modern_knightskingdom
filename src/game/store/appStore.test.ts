// @vitest-environment happy-dom
// The settings as a visit begins: those that were kept, and for the rest what is usual, or what the player's own system asks for.
import '@/testing/page';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GAMEPAD_BUTTONS } from '../data/gamepadInput';
import { DEFAULT_KEYBINDS } from '../data/keybinds';

/** what the browser says when it is asked how its owner likes things */
let wishes: string[];
beforeEach(() => {
  localStorage.clear();
  wishes = [];
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: wishes.includes(query) }) as MediaQueryList);
});
afterEach(() => { vi.restoreAllMocks(); });

/** the app as it begins with these settings kept in the browser */
async function begun(kept?: unknown) {
  if (kept !== undefined) localStorage.setItem('kk_settings', typeof kept === 'string' ? kept : JSON.stringify(kept));
  vi.resetModules();
  return (await import('./appStore')).useAppStore.getState;
}
const settings = async (kept?: unknown) => (await begun(kept))().settings;

describe('the settings of a visit', () => {
  it('are the usual ones for whoever comes for the first time', async () => {
    const first = await settings();
    expect(first).toMatchObject({ uiTheme: 'glass', wordSize: 1, strongContrast: false, keybinds: DEFAULT_KEYBINDS, gamepadButtons: DEFAULT_GAMEPAD_BUTTONS });
    expect(localStorage.getItem('kk_settings')).toBeNull(); // (nothing is kept before something is set)
  });

  it('begin with a quality that suits the machine, and only then', async () => {
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(16);
    expect((await settings()).graphicsQuality).toBe('ultra');
    expect((await settings({ fov: 90 })).graphicsQuality).toBe('balanced'); // (whoever has been here before keeps what they know)
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(4);
    localStorage.clear();
    expect((await settings()).graphicsQuality).toBe('balanced');
  });

  it('are what was kept, with what has come since then as usual', async () => {
    const then = await settings({ uiTheme: 'leather', fov: 90, keybinds: { jump: 'KeyZ' }, gamepadButtons: { jump: 6 } });
    expect(then).toMatchObject({ uiTheme: 'leather', fov: 90, wordSize: 1, keybinds: { ...DEFAULT_KEYBINDS, jump: 'KeyZ' }, gamepadButtons: { ...DEFAULT_GAMEPAD_BUTTONS, jump: 6 } });
  });

  it('have nothing left of what was once a setting and is none any more', async () => {
    const then = await settings({ fov: 90, minimapDefaultSize: 'large' });
    expect(then.fov).toBe(90);
    expect(Object.keys(then).sort()).toEqual(Object.keys(await settings()).sort());
  });

  it('are the usual ones if what was kept cannot be read, or names a style that is no more', async () => {
    expect((await settings('{"uiTheme":"leath')).uiTheme).toBe('glass');
    expect(await settings({ uiTheme: 'heraldic', fov: 90 })).toMatchObject({ uiTheme: 'glass', fov: 90 });
  });

  it('begin with the contrast that the system asks for, until it has been set here', async () => {
    wishes = ['(prefers-contrast: more)'];
    expect((await settings()).strongContrast).toBe(true);
    expect((await settings({ fov: 90 })).strongContrast).toBe(true); // (kept before there was such a setting)
    expect((await settings('{"fov":')).strongContrast).toBe(true);
    expect((await settings({ strongContrast: false })).strongContrast).toBe(false);
    wishes = [];
    expect((await settings({ strongContrast: true })).strongContrast).toBe(true);
  });

  it('are all kept as soon as one of them is set', async () => {
    const app = await begun();
    app().updateSettings({ wordSize: 1.25 });
    expect(JSON.parse(localStorage.getItem('kk_settings')!)).toEqual({ ...app().settings, wordSize: 1.25 });
    app().setKeybind('jump', 'KeyZ');
    app().setGamepadButton('jump', 6);
    expect(await settings()).toEqual(app().settings);
    expect(app().settings.keybinds.jump).toBe('KeyZ');
    app().resetKeybinds();
    app().resetGamepadButtons();
    expect(await settings()).toMatchObject({ wordSize: 1.25, keybinds: DEFAULT_KEYBINDS, gamepadButtons: DEFAULT_GAMEPAD_BUTTONS });
  });
});
