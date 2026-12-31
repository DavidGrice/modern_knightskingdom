import { describe, expect, it } from 'vitest';
import { helpSteps } from './HelpStack';
import { DEFAULT_KEYBINDS } from '@/game/data/keybinds';
import { DEFAULT_GAMEPAD_BUTTONS } from '@/game/data/gamepadInput';

const text = (...a: Parameters<typeof helpSteps>) => helpSteps(...a).map((s) => s.body).join('\n');
const DEFAULTS = { keybinds: DEFAULT_KEYBINDS, gamepadButtons: DEFAULT_GAMEPAD_BUTTONS };

describe('helpSteps', () => {
  it('names the keys and the mouse to whoever plays with them: a tree is felled with a held click, somebody spoken to with E', () => {
    const t = text(DEFAULTS, 'keyboard');
    expect(t).toContain('WASD walks');
    expect(t).toContain('M opens a large map of all the land.');
    expect(t).toContain('herb patch and hold left-click');
    expect(t).not.toMatch(/hold E\b/);
    expect(t).toContain('press E near them to talk');
    expect(t).toContain('hold Enter to take it up');
    expect(t).toContain('Press K to lay them on your shield');
    expect(t).toContain('Press B for the build view');
    expect(t).toContain('strike with (left-click) and a shield to block with (right-click, held). 1, 2, 3, 4 and 5 take your weapons in hand, and Q the next one.');
    expect(t).toContain('Press X or the middle mouse button to mark those you can see');
    expect(t).toContain('hold T and point at one of the orders');
  });

  it('names the keys the player has given', () => {
    const t = text({ ...DEFAULTS, keybinds: { ...DEFAULT_KEYBINDS, interact: 'KeyZ', craft: 'KeyY', swapWeapon: 'Tab', spear: 'KeyU', accept: 'KeyX' } }, 'keyboard');
    expect(t).toContain('press Z near them to talk');
    expect(t).toContain('Press Y to see everything that can be made');
    expect(t).toContain('1, 2, U, 4 and 5 take your weapons in hand, and Tab the next one');
    expect(t).toContain('hold X to take it up');
  });

  it('names a pad’s buttons, and of the keys only what it has no button for', () => {
    const t = text({ ...DEFAULTS, gamepadButtons: { ...DEFAULT_GAMEPAD_BUTTONS, interact: 1, accept: 2 } }, 'gamepad');
    expect(t).toContain('The left stick walks, the right one looks around, RB sprints (which takes stamina) and A jumps.');
    expect(t).toContain('A large map of all the land is in the row of windows, with the satchel (LB).');
    expect(t).toContain('herb patch and hold B:');
    expect(t).toContain('press B near them to talk');
    expect(t).toContain('hold X to take it up');
    expect(t).toContain('Press B on the keyboard for the build view');
    expect(t).toContain('strike with (RT) and a shield to block with (LT). Y takes the next weapon in hand.');
    expect(t).toContain('Press X on the keyboard to mark those you can see');
    expect(t).not.toContain('point at one of the orders'); // (which takes the mouse)
    expect(t).not.toMatch(/WASD|Enter|\b1, 2\b/);
  });

  it('names what is on the screen to whoever plays with their fingers, and no key or button', () => {
    const t = text(DEFAULTS, 'touch');
    expect(t).toContain('herb patch and hold Act:');
    expect(t).toContain('Tap the map to see all of the land at once.');
    expect(t).toContain('Tap the satchel and then Crafting');
    expect(t).toContain('Tap the satchel and then Quests');
    expect(t).toContain('Tap the satchel and then Abilities to lay them on your shield');
    expect(t).toContain('Tap the hammer for the build view');
    expect(t).toContain('above your weapons: tap it to take it up');
    expect(t).toContain('strike with (Act) and a shield to block with (Guard). Press Guard as you walk, and you roll out of the way. Tap a weapon at the lower edge to take it in hand.');
    expect(t).toContain('the button with the chevron marks those you can see');
    expect(t).not.toMatch(/WASD|click|Enter|\(I\)/);
  });

  it('tells of the buttons that there are in the layout they have chosen', () => {
    const two = text({ ...DEFAULTS, touchLayout: 'two' }, 'touch'), tap = text({ ...DEFAULTS, touchLayout: 'tap' }, 'touch');
    expect(two).toContain('strike with (Strike) and a shield to block with (Guard). Tap a weapon');
    expect(tap).toContain('Tap a tree, a boulder, a fishing spot or a herb patch, and your knight goes and works at it:');
    expect(tap).toContain('tap them to talk');
    expect(tap).not.toMatch(/\bAct\b/);
  });
});
