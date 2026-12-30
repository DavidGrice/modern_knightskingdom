// What the player's hand on the mouse does in a fight. (What a blow does is combat's own: game/combat/.)
import { createElement as h } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { marking } from '@/game/marking';
import { mountScene, type Mounted } from '@/testing/scene';
import { combatState } from '@/game/combat';
import { useLists } from '@/game/tilt/now';
import { jousting } from '@/testing/joust';
import { begin, game } from '@/testing/session';
import CombatController from './CombatController';

let world: Mounted;
beforeEach(async () => {
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', { pointerLockElement: null });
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

it('in a joust the left button strikes nobody, and the right one holds up the shield, though a crossbow is readied', () => {
  game().addItems({ crossbow: 1, bolt: 5 }, 'grant');
  Object.assign(combatState, { weapon: 'ranged', rangedWeapon: 'crossbow', aiming: false, blocking: false });
  jousting();
  const { attackAt, drawStart } = combatState;
  press(0);
  press(2);
  expect([combatState.attackAt, combatState.drawStart, combatState.aiming, combatState.blocking, game().inventory.bolt]).toEqual([attackAt, drawStart, false, true, 5]);
  world.canvas.dispatchEvent(Object.assign(new Event('mouseup'), { button: 2 }));
  useLists.setState({ joust: null });
  Object.assign(combatState, { blocking: false });
  press(2);
  expect([combatState.aiming, combatState.blocking]).toEqual([true, false]);
  Object.assign(combatState, { weapon: 'melee', aiming: false });
});
