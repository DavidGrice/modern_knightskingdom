'use client';
// What one carries, shelf by shelf, and the one of them that one looks at: what it is, what it is for, and what can be done with
// it here.
import { useState } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { Button, Part, Tile } from '@/components/ui/kit';
import { readyWeapon } from '@/game/combat';
import { consume } from '@/game/consume';
import { itemOf } from '@/game/crafting/designs';
import { isWeaponPiece, SATCHEL, type Weapon } from '@/game/crafting/pieces';
import { describe, madeOf, nameOf } from '@/game/crafting/words';
import { SHELVES, shelfOf, usesOf } from '@/game/data/goodsUses';
import { amountOf, consumeVerb, EDIBLES, ITEMS, UTILITY_POTIONS } from '@/game/data/items';
import { RUNES, weaponSlotOfItem } from '@/game/data/melee';
import { isBulkGood, storageCapacity } from '@/game/storage';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { capital } from '@/lib/words';
import Shown, { GoodPicture } from '../shared/Shown';

const ORDER = Object.keys(ITEMS) as ItemId[];

/** Of the weapons that are counted as this, the one that would be taken in hand; null for anything that is no weapon. */
function weaponOf(id: ItemId): Weapon | null {
  const own = useGameStore.getState().pieces.filter(isWeaponPiece).filter((piece) => piece.at === SATCHEL && itemOf(piece) === id);
  return own.find(({ chosen }) => chosen) ?? own[0] ?? null;
}
function wordsAbout(id: ItemId): string[] {
  const weapon = weaponOf(id), rune = weapon && RUNES[weapon.kind];
  if (!weapon) return usesOf(id);
  return [madeOf(weapon), ...describe(weapon, { condition: weapon.condition, rune: !!rune && (useGameStore.getState().inventory[rune] ?? 0) > 0 }).does];
}

export default function GoodsTab() {
  const stock = useGameStore((s) => s.inventory), holds = useGameStore((s) => storageCapacity(s.buildings));
  const has = ORDER.filter((id) => (stock[id] ?? 0) > 0);
  const shelves = SHELVES.map((shelf) => ({ ...shelf, goods: has.filter((id) => shelfOf(id) === shelf.id) })).filter(({ goods }) => goods.length);
  const [looksAt, setLooksAt] = useState(shelves[0]?.goods[0]), one = looksAt ?? shelves[0]?.goods[0]; // (one that is used up is looked at until another is)
  if (!one) return <p>Your satchel is empty. The woods are full of things to fill it with.</p>;
  const isFull = (id: ItemId) => isBulkGood(id) && (stock[id] ?? 0) >= holds;
  return (
    <div className="game-two">
      <Good key={one} id={one} many={stock[one] ?? 0} holds={isBulkGood(one) ? holds : null} full={isFull(one)} />
      <div className="game-side">
        {shelves.map(({ id: shelf, name, goods }) => (
          <Part key={shelf} title={name}>
            <div className="ui-tiles sa-goods">
              {goods.map((id) => (
                <Tile key={id} on={id === one} aria-label={`${amountOf(id, stock[id]!)}${isFull(id) ? ', your stores are full' : ''}`} onClick={() => setLooksAt(id)}>
                  <Icon name={ITEMS[id].mark} size="1.75rem" />
                  <b>{stock[id]!.toLocaleString()}</b>
                  <small>{ITEMS[id].name}</small>
                  {isFull(id) && <small>Full</small>}
                </Tile>
              ))}
            </div>
          </Part>
        ))}
      </div>
    </div>
  );
}

function Good({ id, many, holds, full }: { id: ItemId; many: number; holds: number | null; full: boolean }) {
  const weapon = weaponOf(id);
  return (
    <Shown picture={<GoodPicture id={id} />} name={weapon ? nameOf(weapon) : ITEMS[id].name} told="What it is for" does={<Doing id={id} none={!many} />}>
      <p>{many ? `You have ${amountOf(id, many)}.` : 'You have none left.'}{holds !== null && ` Your stores hold ${holds} of each kind.`}</p>
      {full && <p>They are full, and what you gather more of it is left behind. A Stockpile or a Storehouse makes room.</p>}
      {wordsAbout(id).map((words) => <p key={words}>{words}</p>)}
    </Shown>
  );
}

/** what can be done with it from here, if anything */
function Doing({ id, none }: { id: ItemId; none: boolean }) {
  const { takeInHand, setPanel } = useGameStore.getState(), slot = weaponSlotOfItem(id);
  if (EDIBLES[id] || UTILITY_POTIONS.includes(id)) return <Button kind="main" mark={ITEMS[id].mark} disabled={none} onClick={() => consume(id)}>{capital(consumeVerb(id))} one</Button>;
  if (slot) {
    const take = () => {
      const weapon = weaponOf(id);
      if (weapon) takeInHand(weapon.id);
      readyWeapon(slot);
    };
    return <Button kind="main" mark={ITEMS[id].mark} disabled={none} onClick={take}>Take it in hand</Button>;
  }
  if (id.startsWith('dye_')) return <Button mark="palette" onClick={() => setPanel('appearance')}>Change how you look</Button>;
  return null;
}
