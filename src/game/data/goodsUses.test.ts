// What the satchel says of each good, and where it lies there.
import { expect, it } from 'vitest';
import type { ItemId } from '../types';
import { shelfOf, SHELVES, usesOf } from './goodsUses';
import { ITEMS } from './items';
import { weaponSlotOfItem } from './melee';

const ALL = Object.keys(ITEMS) as ItemId[];

it('has something to say of everything but a weapon, in whole and plain sentences', () => {
  expect(ALL.filter((id) => !weaponSlotOfItem(id) && !usesOf(id).length)).toEqual([]);
  const said = ALL.flatMap((id) => usesOf(id));
  expect(said.filter((words) => !/^[A-Z].*\.$/.test(words) || /[—–’_{]|undefined/.test(words))).toEqual([]);
});

it('says what it gives back, what is built of it and what goes into it', () => {
  expect(usesOf('fish')).toEqual(['Eat it, and you get 1 vigour back.', "It goes into Cooked Fish and Fisherman's Stew."]);
  expect(usesOf('stone')).toEqual(['You build with it.', 'It goes into Builder Hammers and Crossbow Bolts.']);
  expect(usesOf('plank')[1]).toMatch(/^It goes into Pickaxes, .* and \d+ other things\.$/);
  expect(usesOf('gold')).toHaveLength(1);
});

it('lays each on one of its shelves, and leaves none of them empty', () => {
  expect([...new Set(ALL.map(shelfOf))].sort()).toEqual(SHELVES.map(({ id }) => id).sort());
  const on = (['bread', 'potion_stamina', 'plank', 'leather', 'star_bar', 'axe', 'arrow', 'sword_crested', 'helmet', 'gold', 'ruby_clear', 'cart'] as const).map(shelfOf);
  expect(on).toEqual(['food', 'food', 'stuff', 'stuff', 'stuff', 'gear', 'gear', 'gear', 'gear', 'rest', 'rest', 'rest']);
});
