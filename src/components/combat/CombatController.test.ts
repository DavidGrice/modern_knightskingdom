// What the player's hand on the mouse does in a fight. (What a blow does is combat's own: game/combat/.)
import { createElement as h } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { marking } from '@/game/marking';
import { mountScene, type Mounted } from '@/testing/scene';
import { begin, game } from '@/testing/session';
import CombatController from './CombatController';

let world: Mounted;
beforeEach(async () => {
  vi.stubGlobal('window', new EventTarget());
  begin();
  marking.asked = false;
  world = await mountScene(h(CombatController));
});
afterEach(async () => {
  await world.unmount();
  vi.unstubAllGlobals();
});
/** a press on the world; gives back whether the browser is kept from what it would do */
const press = (button: number) => !world.canvas.dispatchEvent(Object.assign(new Event('mousedown', { cancelable: true }), { button }));

it('the middle button marks the enemies in sight, and does not scroll the page', () => {
  expect([press(1), marking.asked]).toEqual([true, true]);
  marking.asked = false;
  game().setPanel('inventory');
  press(1);
  expect(marking.asked).toBe(false);
});
