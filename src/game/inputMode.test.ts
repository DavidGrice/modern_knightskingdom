import { describe, expect, it } from 'vitest';
import { attackLabel, blockLabel, clickHoldLabel, controlLabel, interactLabel, nameControls } from './inputMode';
import { DEFAULT_KEYBINDS } from './data/keybinds';
import { DEFAULT_GAMEPAD_BUTTONS } from './data/gamepadInput';
import { CAMPAIGN } from './data/campaign';
import { DEFENDER_ORDERS } from './data/defenderOrders';
import { NPCS } from './data/npcs';
import { QUESTS } from './data/quests';
import { WEAPON_WAYS } from './data/weapons';

const DEFAULTS = { keybinds: DEFAULT_KEYBINDS, gamepadButtons: DEFAULT_GAMEPAD_BUTTONS };
const REBOUND = { keybinds: { ...DEFAULT_KEYBINDS, interact: 'KeyZ' }, gamepadButtons: { ...DEFAULT_GAMEPAD_BUTTONS, interact: 1, attack: 5, block: 4 } };

describe('interactLabel', () => {
  it('names the default binding on each device', () => {
    expect(interactLabel('keyboard', DEFAULTS)).toBe('E');
    expect(interactLabel('gamepad', DEFAULTS)).toBe('X');
    expect(interactLabel('touch', DEFAULTS)).toBe('E');
  });

  it('follows a rebind on keyboard and gamepad; touch\'s on-screen button is always E', () => {
    expect(interactLabel('keyboard', REBOUND)).toBe('Z');
    expect(interactLabel('gamepad', REBOUND)).toBe('B');
    expect(interactLabel('touch', REBOUND)).toBe('E');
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
    expect(clickHoldLabel('touch', REBOUND)).toBe('E');
  });
});

describe('attackLabel / blockLabel', () => {
  it('name the mouse buttons, the pad\'s own bindings, or the touch glyphs', () => {
    expect([attackLabel('keyboard', REBOUND), blockLabel('keyboard', REBOUND)]).toEqual(['LMB', 'RMB']);
    expect([attackLabel('gamepad', DEFAULTS), blockLabel('gamepad', DEFAULTS)]).toEqual(['RT', 'LT']);
    expect([attackLabel('gamepad', REBOUND), blockLabel('gamepad', REBOUND)]).toEqual(['RB', 'LB']);
    expect([attackLabel('touch', REBOUND), blockLabel('touch', REBOUND)]).toEqual(['⚔', '🛡']);
  });
});
