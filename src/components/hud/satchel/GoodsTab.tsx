'use client';
// What one carries, shelf by shelf, and the one of them that one looks at: what it is, what it is for, and what can be done with
// it here.
import { useReducer, useState } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { Button, Part, Tile } from '@/components/ui/kit';
import { readyWeapon, weaponInHand } from '@/game/combat';
import { consume } from '@/game/consume';
import { ARMOUR, isArms, itemOf } from '@/game/crafting/designs';
import { inHand, SATCHEL, type Piece } from '@/game/crafting/pieces';
import { describe, edgeOf, madeOf, nameOf } from '@/game/crafting/words';
import { SHELVES, shelfOf, usesOf } from '@/game/data/goodsUses';
import { amountOf, consumeVerb, EDIBLES, ITEMS, UTILITY_POTIONS } from '@/game/data/items';
import { RUNES } from '@/game/data/melee';
import { isBulkGood, storageCapacity } from '@/game/storage';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { capital } from '@/lib/words';
import Naming from '../shared/Naming';
import Shown, { GoodPicture } from '../shared/Shown';
import { useReading } from '../useReading';

const ORDER = Object.keys(ITEMS) as ItemId[];

/** One tile: a good, or one weapon or piece of armor, for each of those was made by itself. */
interface Row { key: string; id: ItemId; piece?: Piece }

/** where the one that they use is */
const isIn = ({ kind }: Piece): string => (kind === 'shield' ? 'On your arm' : kind === 'helmet' || kind === 'chestplate' ? 'Worn' : 'In hand');

function wordsAbout({ id, piece }: Row, stock: Partial<Record<ItemId, number>>): string[] {
  const rune = piece && isArms(piece) && RUNES[piece.kind];
  if (!piece) return usesOf(id);
  return [madeOf(piece), ...describe(piece, { condition: piece.condition, rune: !!rune && (stock[rune] ?? 0) > 0 }).does];
}

export default function GoodsTab() {
  const stock = useGameStore((s) => s.inventory), pieces = useGameStore((s) => s.pieces), holds = useGameStore((s) => storageCapacity(s.buildings));
  const slot = useReading(weaponInHand), inUse = new Set([slot, ...ARMOUR].map((kind) => inHand(pieces, kind)?.id));
  const made = pieces.filter(({ at }) => at === SATCHEL);
  const rows = ORDER.filter((id) => (stock[id] ?? 0) > 0).flatMap((id): Row[] => {
    const own = made.filter((piece) => itemOf(piece) === id);
    return own.length ? own.map((piece) => ({ key: piece.id, id, piece })) : [{ key: id, id }];
  });
  const shelves = SHELVES.map((shelf) => ({ ...shelf, rows: rows.filter(({ id }) => shelfOf(id) === shelf.id) })).filter((shelf) => shelf.rows.length);
  // (a good that is used up is looked at until another is; a weapon that is gone is gone)
  const first = shelves[0]?.rows[0], [looksAt, setLooksAt] = useState(first?.key);
  const one = rows.find(({ key }) => key === looksAt) ?? (looksAt && looksAt in ITEMS ? { key: looksAt, id: looksAt as ItemId } : first);
  if (!one) return <p>Your satchel is empty. The woods are full of things to fill it with.</p>;
  const isFull = (id: ItemId) => isBulkGood(id) && (stock[id] ?? 0) >= holds;
  return (
    <div className="game-two">
      <Good key={one.key} row={one} stock={stock} holds={isBulkGood(one.id) ? holds : null} full={isFull(one.id)} held={!!one.piece && inUse.has(one.piece.id)} />
      <div className="game-side">
        {shelves.map(({ id: shelf, name, rows: all }) => (
          <Part key={shelf} title={name}>
            <div className="ui-tiles sa-goods">
              {all.map(({ key, id, piece }) => (piece ? (
                <Tile key={key} on={key === one.key} onClick={() => setLooksAt(key)}>
                  <Icon name={ITEMS[id].mark} size="1.75rem" />
                  <small>{nameOf(piece)}</small>
                  <small>{inUse.has(piece.id) ? isIn(piece) : capital(edgeOf(piece) ?? '')}</small>
                </Tile>
              ) : (
                <Tile key={key} on={key === one.key} aria-label={`${amountOf(id, stock[id]!)}${isFull(id) ? ', your stores are full' : ''}`} onClick={() => setLooksAt(key)}>
                  <Icon name={ITEMS[id].mark} size="1.75rem" />
                  <b>{stock[id]!.toLocaleString()}</b>
                  <small>{ITEMS[id].name}</small>
                  {isFull(id) && <small>Full</small>}
                </Tile>
              )))}
            </div>
          </Part>
        ))}
      </div>
    </div>
  );
}

function Good({ row, stock, holds, full, held }: { row: Row; stock: Partial<Record<ItemId, number>>; holds: number | null; full: boolean; held: boolean }) {
  const { id, piece } = row, many = stock[id] ?? 0;
  return (
    <Shown picture={<GoodPicture id={id} />} name={piece ? nameOf(piece) : ITEMS[id].name} told="What it is for" does={<Doing id={id} piece={piece} none={!many} held={held} />}>
      {!piece && <p>{many ? `You have ${amountOf(id, many)}.` : 'You have none left.'}{holds !== null && ` Your stores hold ${holds} of each kind.`}</p>}
      {full && <p>They are full, and what you gather more of it is left behind. A Stockpile or a Storehouse makes room.</p>}
      {wordsAbout(row, stock).map((words) => <p key={words}>{words}</p>)}
      {piece && <Naming key={piece.id} piece={piece} />}
    </Shown>
  );
}

/** what can be done with it from here, if anything; `held`: they have it in hand */
function Doing({ id, piece, none, held }: Omit<Row, 'key'> & { none: boolean; held: boolean }) {
  const { takeInHand, setPanel } = useGameStore.getState(), [, lookAgain] = useReducer((n: number) => n + 1, 0);
  if (EDIBLES[id] || UTILITY_POTIONS.includes(id)) return <Button kind="main" mark={ITEMS[id].mark} disabled={none} onClick={() => consume(id)}>{capital(consumeVerb(id))} one</Button>;
  if (piece) {
    const take = () => { takeInHand(piece.id); if (isArms(piece)) readyWeapon(piece.kind); lookAgain(); };
    const [is, takes] = isArms(piece) ? ['You have it in hand.', 'Take it in hand'] : piece.kind === 'shield' ? ['You have it on your arm.', 'Carry this one'] : ['You wear it.', 'Wear this one'];
    return <div className="shown-does"><p role="status">{held && is}</p><Button kind="main" mark={ITEMS[id].mark} disabled={held} onClick={take}>{takes}</Button></div>;
  }
  if (id.startsWith('dye_')) return <Button mark="palette" onClick={() => setPanel('appearance')}>Change how you look</Button>;
  return null;
}
