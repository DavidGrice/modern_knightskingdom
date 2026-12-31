'use client';
// What one carries, shelf by shelf, and the one of them that one looks at: what it is, what it is for, and what can be done with
// it here.
import { useState } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { Button, Part, Tile } from '@/components/ui/kit';
import { readyWeapon } from '@/game/combat';
import { consume } from '@/game/consume';
import { itemOf } from '@/game/crafting/designs';
import { SATCHEL } from '@/game/crafting/pieces';
import { brickFor, brickLabel } from '@/game/data/brickResources';
import { SHELVES, shelfOf, usesOf } from '@/game/data/goodsUses';
import { amountOf, consumeVerb, EDIBLES, ITEMS, UTILITY_POTIONS } from '@/game/data/items';
import { weaponSlotOfItem } from '@/game/data/melee';
import { isBulkGood, storageCapacity } from '@/game/storage';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { capital } from '@/lib/words';

const ORDER = Object.keys(ITEMS) as ItemId[];

export default function GoodsTab() {
  const stock = useGameStore((s) => s.inventory), holds = useGameStore((s) => storageCapacity(s.buildings));
  const [looksAt, setLooksAt] = useState<ItemId | null>(null);
  const has = ORDER.filter((id) => (stock[id] ?? 0) > 0);
  const shelves = SHELVES.map((shelf) => ({ ...shelf, goods: has.filter((id) => shelfOf(id) === shelf.id) })).filter(({ goods }) => goods.length);
  const one = looksAt ?? shelves[0]?.goods[0]; // (one that is used up is looked at until another is)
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
  return (
    <div className="sa-good">
      <Picture id={id} />
      <h2 className="ui-head">{ITEMS[id].name}</h2>
      <div className="sa-told" role="group" aria-label="What it is for" tabIndex={0}>
        <p>{many ? `You have ${amountOf(id, many)}.` : 'You have none left.'}{holds !== null && ` Your stores hold ${holds} of each kind.`}</p>
        {full && <p>They are full, and what you gather more of it is left behind. A Stockpile or a Storehouse makes room.</p>}
        {usesOf(id).map((words) => <p key={words}>{words}</p>)}
      </div>
      <Doing id={id} none={!many} />
    </div>
  );
}

/** A good that is one of the original's own pieces is shown as that, with its name; where there is no picture of it, by its mark
 *  like any other. */
function Picture({ id }: { id: ItemId }) {
  const [lost, setLost] = useState(false), piece = lost ? null : brickFor(id);
  if (!piece) return <div className="sa-picture"><Icon name={ITEMS[id].mark} size="100%" /></div>;
  return (
    <figure className="sa-picture">
      <img src={piece.thumb} alt="" draggable={false} onError={() => setLost(true)} />
      <figcaption className="ui-note">{brickLabel(id, ITEMS[id].name)}</figcaption>
    </figure>
  );
}

/** what can be done with it from here, if anything */
function Doing({ id, none }: { id: ItemId; none: boolean }) {
  const { takeInHand, setPanel } = useGameStore.getState(), slot = weaponSlotOfItem(id);
  if (EDIBLES[id] || UTILITY_POTIONS.includes(id)) return <Button kind="main" mark={ITEMS[id].mark} disabled={none} onClick={() => consume(id)}>{capital(consumeVerb(id))} one</Button>;
  if (slot) {
    const take = () => {
      // (of those that are counted as the same, the one they would use anyway)
      const own = useGameStore.getState().pieces.filter((piece) => piece.at === SATCHEL && piece.kind === slot && itemOf(piece) === id);
      const best = own.find(({ chosen }) => chosen) ?? own[0];
      if (best) takeInHand(best.id);
      readyWeapon(slot);
    };
    return <Button kind="main" mark={ITEMS[id].mark} disabled={none} onClick={take}>Take it in hand</Button>;
  }
  if (id.startsWith('dye_')) return <Button mark="palette" onClick={() => setPanel('appearance')}>Change how you look</Button>;
  return null;
}
