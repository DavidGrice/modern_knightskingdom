// Eating and drinking out of the satchel: what it gives back, and that nothing is wasted.
import { beforeEach, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { gameClock } from './clock';
import { combatState } from './combat';
import { consume, NIGHT_VISION } from './consume';
import { worldEnv } from './env';

const said = vi.fn();
beforeEach(() => {
  vi.spyOn(audio, 'play').mockReturnValue(null);
  said.mockClear();
  worldEnv.nightVisionUntil = 0;
  begin({ inventory: { bread: 2, potion_heal: 1, potion_stamina: 1, potion_nightvision: 1, wood: 3 }, notify: said });
  // (a new game has set how much of both there can be)
  Object.assign(combatState, { hp: 3, maxHp: 10, stamina: 20, maxStamina: 100 });
});

it('food gives vigour back, never more than there is room for, and says so', () => {
  consume('bread');
  expect([combatState.hp, game().inventory.bread]).toEqual([7, 1]);
  expect(said).toHaveBeenLastCalledWith('You eat the Fresh Bread and get 4 vigour back.');
  combatState.hp = combatState.maxHp - 1;
  consume('potion_heal');
  expect([combatState.hp, game().inventory.potion_heal ?? 0]).toEqual([combatState.maxHp, 0]);
  expect(said.mock.lastCall![0]).toMatch(/^You drink the Healing Draught/);
});

it('stays in the satchel as long as it would do nothing', () => {
  Object.assign(combatState, { hp: combatState.maxHp, stamina: combatState.maxStamina });
  consume('bread');
  consume('potion_stamina');
  expect(game().inventory).toMatchObject({ bread: 2, potion_stamina: 1 });
  expect(said.mock.calls.map(([words]) => words)).toEqual(['You have all your vigour. Keep it for later.', 'You have all your stamina. Keep it for later.']);
});

it('the two draughts do what they are for', () => {
  consume('potion_stamina');
  consume('potion_nightvision');
  expect([combatState.stamina, game().inventory.potion_stamina ?? 0, game().inventory.potion_nightvision ?? 0]).toEqual([100, 0, 0]);
  expect(worldEnv.nightVisionUntil - gameClock.now()).toBeGreaterThan(NIGHT_VISION - 1000);
});

it('leaves alone what is no food, and what there is none of', () => {
  consume('wood');
  consume('fish_stew');
  expect([game().inventory.wood, combatState.hp, said.mock.calls]).toEqual([3, 3, []]);
});
