import { describe, expect, it } from 'vitest';
import { clickHoldLabel, controlLabel, interactLabel, nameControls } from './inputMode';
import { DEFAULT_KEYBINDS } from './data/keybinds';
import { DEFAULT_GAMEPAD_BUTTONS } from './data/gamepadInput';
import { CAMPAIGN } from './data/campaign';
import { DEFENDER_ORDERS } from './data/defenderOrders';
import { NPCS } from './data/npcs';
import { QUESTS } from './data/quests';
import { TOUCH_LAYOUTS, type TouchLayout } from './touch/layouts';
import { WEAPON_WAYS } from './data/weapons';

const DEFAULTS = { keybinds: DEFAULT_KEYBINDS, gamepadButtons: DEFAULT_GAMEPAD_BUTTONS };
const REBOUND = { keybinds: { ...DEFAULT_KEYBINDS, interact: 'KeyZ' }, gamepadButtons: { ...DEFAULT_GAMEPAD_BUTTONS, interact: 1, attack: 5, block: 4 } };

describe('interactLabel', () => {
  it('names the default binding on each device', () => {
    expect(interactLabel('keyboard', DEFAULTS)).toBe('E');
    expect(interactLabel('gamepad', DEFAULTS)).toBe('X');
    expect(interactLabel('touch', DEFAULTS)).toBe('Act');
  });

  it('follows a rebind on keyboard and gamepad; touch\'s on-screen button is called what stands on it', () => {
    expect(interactLabel('keyboard', REBOUND)).toBe('Z');
    expect(interactLabel('gamepad', REBOUND)).toBe('B');
    expect(interactLabel('touch', REBOUND)).toBe('Act');
  });
});

describe('nameControls', () => {
  it('puts what the player presses in the place of an action in braces, on what they are playing with', () => {
    const text = 'Build a gate ({build}), then talk to him ({interact})';
    expect(nameControls(text, 'keyboard', DEFAULTS)).toBe('Build a gate (B), then talk to him (E)');
    expect(nameControls(text, 'gamepad', REBOUND)).toBe('Build a gate (B), then talk to him (B)'); // the pad's own B, and the key: no button builds
    expect(nameControls(text, 'keyboard', REBOUND)).toBe('Build a gate (B), then talk to him (Z)');
    expect(nameControls('1 {gold} {} { build }', 'keyboard', DEFAULTS)).toBe('1 {gold} {} { build }');
  });

  it('a pad names the button it has for something, else the key', () => {
    const named = (device: 'gamepad' | 'keyboard') => ['interact', 'accept', 'jump', 'sprint', 'dodge', 'swapWeapon', 'inventory', 'craft', 'quests', 'roster'].map((action) => controlLabel(action, device, DEFAULTS));
    expect(named('gamepad')).toEqual(['X', 'B', 'A', 'RB', 'R-Stick Click', 'Y', 'LB', 'Back', 'L-Stick Click', 'N']);
    expect(named('keyboard')).toEqual(['E', 'Enter', 'Space', 'Shift', 'R', 'Q', 'I', 'C', 'J', 'N']);
  });

  it('names what a mouse button does as well, which no key can be given to', () => {
    const text = 'Hold {block} to aim, {attack} to loose';
    expect(nameControls(text, 'keyboard', REBOUND)).toBe('Hold RMB to aim, LMB to loose');
    expect(nameControls(text, 'gamepad', REBOUND)).toBe('Hold LB to aim, RB to loose');
  });

  it('every action the game\'s words name in braces is one', () => {
    const words = JSON.stringify([
      ...Object.values(CAMPAIGN).flatMap((s) => s.steps.map((x) => x.objective)), QUESTS, NPCS, DEFENDER_ORDERS, WEAPON_WAYS,
    ]);
    const named = [...new Set([...words.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
    expect(named).toEqual(expect.arrayContaining(['attack', 'block', 'build']));
    expect(named.filter((a) => !(a in DEFAULT_KEYBINDS) && a !== 'attack' && a !== 'block')).toEqual([]);
  });
});

describe('clickHoldLabel', () => {
  it('is a held click on keyboard/mouse, else the device\'s interact control', () => {
    expect(clickHoldLabel('keyboard', REBOUND)).toBe('Click');
    expect(clickHoldLabel('gamepad', REBOUND)).toBe('B');
    expect(clickHoldLabel('touch', REBOUND)).toBe('Act');
  });
});

describe('attack and block', () => {
  const both = (device: 'keyboard' | 'gamepad' | 'touch', b: object) => ['attack', 'block'].map((action) => controlLabel(action, device, { ...DEFAULTS, ...b }));
  it('are the mouse buttons, the pad\'s own bindings, or the words on the buttons of the touch layout', () => {
    expect([both('keyboard', REBOUND), both('gamepad', {}), both('gamepad', REBOUND)]).toEqual([['LMB', 'RMB'], ['RT', 'LT'], ['RB', 'LB']]);
    expect(TOUCH_LAYOUTS.map(({ id }) => both('touch', { touchLayout: id }))).toEqual([['Act', 'Guard'], ['Strike', 'Guard'], ['Act', 'Guard']]);
    expect((['one', 'two'] as TouchLayout[]).map((touchLayout) => nameControls('Hold {sprint}, then {dodge}; {build}', 'touch', { ...DEFAULTS, touchLayout }))).toEqual([
      'Hold the stick at its edge, then Guard; B', 'Hold the stick at its edge, then Roll; B',
    ]);
  });
});
