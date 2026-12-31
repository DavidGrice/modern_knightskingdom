'use client';
// The Armory: what lies there for the player's people, and what more of it the player could lay there from their satchel.
import Icon from '@/components/ui/icons/Icon';
import { Button, Part, Setting } from '@/components/ui/kit';
import { CHESTPLATES } from '@/game/data/armor';
import { ITEMS } from '@/game/data/items';
import { MELEE_TIER_ORDER, meleeTierItem } from '@/game/data/melee';
import { CARRIER_ITEM, CARRIERS } from '@/game/data/villagers';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';

const SHELVES: readonly { title: string; items: readonly ItemId[] }[] = [
  { title: 'Weapons and shields', items: [...MELEE_TIER_ORDER.map((tier) => meleeTierItem('sword', tier)!), 'shield', ...MELEE_TIER_ORDER.map((tier) => meleeTierItem('halberd', tier)!), 'crossbow'] },
  { title: 'Armor', items: ['helmet', ...CHESTPLATES.map(({ item }) => item)] },
  { title: 'To carry with', items: CARRIERS.map(({ id }) => CARRIER_ITEM[id]) },
];
/** the usual ones are named although there is none of them, so that one knows what belongs here */
const isUsual = (item: ItemId) => !item.includes('_');

export default function ArmoryTab() {
  const armory = useGameStore((s) => s.armory), stock = useGameStore((s) => s.inventory), donateToArmory = useGameStore((s) => s.donateToArmory);
  return (
    <>
      <p className="ro-says">What lies here is for your people: you choose what each of them has on the page Equipment. It comes from raids you have beaten, from the crypt, and from your own satchel.</p>
      {SHELVES.map(({ title, items }) => (
        <Part key={title} title={title}>
          {items.filter((item) => isUsual(item) || (armory[item] ?? 0) + (stock[item] ?? 0) > 0).map((item) => {
            const own = stock[item] ?? 0, { name, mark } = ITEMS[item];
            return (
              <Setting key={item} name={<span className="ro-named"><Icon name={mark} />{name}</span>} hint={`${armory[item] || 'None'} in the Armory, ${own || 'none'} in your satchel.`}>
                <Button aria-label={`Lay one ${name} into the Armory`} disabled={!own} onClick={() => donateToArmory(item, 1)}>Lay one in</Button>
              </Setting>
            );
          })}
        </Part>
      ))}
    </>
  );
}
