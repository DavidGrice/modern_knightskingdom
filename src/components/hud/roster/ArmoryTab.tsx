'use client';
// The Armory: what lies there for the player's people, and what more of it the player could lay there from their satchel. Each weapon
// and each piece of armor is there as it was made, those made alike in one row.
import Icon from '@/components/ui/icons/Icon';
import { Button, Part, Setting } from '@/components/ui/kit';
import { itemOf, rung, standard, type Kind } from '@/game/crafting/designs';
import { alike, ARMORY, inHand, SATCHEL } from '@/game/crafting/pieces';
import { madeOf, nameOf } from '@/game/crafting/words';
import { ITEMS } from '@/game/data/items';
import { CARRIER_ITEM, CARRIERS } from '@/game/data/villagers';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';

/** what one of the player's people can fight with, or wear */
const SHELVES: readonly { title: string; kinds: readonly Kind[] }[] = [
  { title: 'Weapons and shields', kinds: ['sword', 'shield', 'halberd', 'crossbow'] }, { title: 'Armor', kinds: ['helmet', 'chestplate'] },
];
const CARRIED = CARRIERS.map(({ id }) => CARRIER_ITEM[id]);

interface Row { key: string; item: ItemId; name: string; there: number; own: number; /** more to say of it */ more?: string; /** the very one that would be laid in */ piece?: string }

export default function ArmoryTab() {
  const armory = useGameStore((s) => s.armory), stock = useGameStore((s) => s.inventory), pieces = useGameStore((s) => s.pieces), donateToArmory = useGameStore((s) => s.donateToArmory);
  /** of a kind that there is none of a plain one is named all the same, so that one knows what belongs here */
  const made = (kind: Kind): Row[] => {
    const all = alike(pieces.filter((piece) => piece.kind === kind && (piece.at === ARMORY || piece.at === SATCHEL))).sort(([a], [b]) => rung(a.plan) - rung(b.plan)), used = inHand(pieces, kind);
    if (!all.length) return [{ key: kind, item: kind, name: nameOf(standard(kind, 'base')), there: 0, own: 0 }];
    return all.map((same) => {
      const [one] = same, name = nameOf(one), own = same.filter(({ at }) => at === SATCHEL).sort((a, b) => Number(a === used) - Number(b === used) || a.condition - b.condition);
      const twin = all.some(([other]) => other !== one && nameOf(other) === name);
      return { key: one.id, item: itemOf(one), name, there: same.length - own.length, own: own.length, piece: own[0]?.id, more: [(twin || one.name) && madeOf(one), own.length > 0 && own[0] === used && 'It is the one that you use.'].filter(Boolean).join(' ') };
    });
  };
  const rowOf = ({ key, item, name, there, own, more, piece }: Row) => (
    <Setting key={key} name={<span className="ro-named"><Icon name={ITEMS[item].mark} />{name}</span>} hint={[`${there || 'None'} in the Armory, ${own || 'none'} in your satchel.`, more].filter(Boolean).join(' ')}>
      <Button aria-label={`Lay one ${name} into the Armory`} disabled={!own} onClick={() => donateToArmory(item, 1, piece)}>Lay one in</Button>
    </Setting>
  );
  return (
    <>
      <p className="ro-says">What lies here is for your people: you choose what each of them has on the page Equipment. It comes from raids you have beaten, from the crypt, and from your own satchel.</p>
      {SHELVES.map(({ title, kinds }) => <Part key={title} title={title}>{kinds.flatMap(made).map(rowOf)}</Part>)}
      <Part title="To carry with">{CARRIED.map((item) => rowOf({ key: item, item, name: ITEMS[item].name, there: armory[item] ?? 0, own: stock[item] ?? 0 }))}</Part>
    </>
  );
}
