'use client';
// What can be bought or sold somewhere: the good one looks at, with what it is for and what it costs just now, and at the side all
// there are. A price here is the very price that is paid (data/pricing.ts), and is looked up again as the market moves.
import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import Icon from '@/components/ui/icons/Icon';
import { Button, Part, Tile } from '@/components/ui/kit';
import { usesOf } from '@/game/data/goodsUses';
import { amountOf, ITEMS } from '@/game/data/items';
import { buyQuote, sellQuote } from '@/game/data/pricing';
import { marketPriceMultiplier, SELL_PRICES } from '@/game/data/trade';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { worthHere } from '@/game/war';
import Shown, { GoodPicture } from '../shared/Shown';
import { useHaggler } from '../shared/useHaggler';
import { useReading } from '../useReading';

/** how often the market is looked at again (it comes to rest within twenty minutes) */
const EVERY = 4000;
export interface Ware { item: ItemId; qty: number; price: number; /** why it is not to be had yet */ not?: string }

/** how much dearer or cheaper than usual a good is just now, from -0.25 to 0.25 */
function useMarket(): (item: ItemId) => number {
  const market = useGameStore((s) => s.marketState), now = useReading(() => Math.floor(Date.now() / EVERY), 1000) * EVERY;
  return (item) => marketPriceMultiplier(market[item], now);
}
/** what there is to say of that, or nothing */
function marketWords(by: number): string | null {
  const percent = Math.round(Math.abs(by) * 100);
  return !percent ? null : by > 0 ? `There is little of it about, so its price is ${percent}% higher than usual.` : `There is plenty of it about, so its price is ${percent}% lower than usual.`;
}
/** how much more or less than the merchant at home they give where the player is */
function useWorth(): (item: ItemId) => number {
  const st = useGameStore(useShallow(({ war, settlements, alliance, destination }) => ({ war, settlements, alliance, destination })));
  return (item) => worthHere(st, item);
}
/** what there is to say of that, or nothing */
function worthWords(worth: number): string | null {
  const percent = Math.round(Math.abs(worth - 1) * 100);
  return !percent ? null : worth > 1 ? `They pay ${percent}% more for it here than the merchant at your home.` : `They pay ${percent}% less for it here than the merchant at your home.`;
}
const Purse = ({ gold }: { gold: number }) => <p className="sh-purse"><Icon name="gold" size="1.375rem" /> You have {gold.toLocaleString()} gold.</p>;

export function ToBuy({ wares, onBuy }: { wares: readonly Ware[]; onBuy: (ware: Ware) => void }) {
  const stock = useGameStore((s) => s.inventory), haggler = useHaggler(), market = useMarket(), worth = useWorth(), gold = stock.gold ?? 0;
  const [looksAt, setLooksAt] = useState(0), costOf = (ware: Ware) => buyQuote(ware, market(ware.item), haggler, worth);
  const one = wares[looksAt] ?? wares[0], cost = costOf(one), moved = marketWords(market(one.item));
  const no = one.not ?? (gold < cost ? `You need ${cost - gold} more gold.` : null);
  return (
    <div className="game-two">
      <Shown
        key={one.item} picture={<GoodPicture id={one.item} />} name={one.qty > 1 ? amountOf(one.item, one.qty) : ITEMS[one.item].name} told="What it is for"
        does={<div className="shown-does"><p role="status">{no ?? `You have ${stock[one.item] ? amountOf(one.item, stock[one.item]!) : 'none yet'}.`}</p><Button kind="main" mark="coin" disabled={!!no} onClick={() => onBuy(one)}>Buy for {cost} gold</Button></div>}
      >
        {usesOf(one.item).map((words) => <p key={words}>{words}</p>)}
        {moved && <p>{moved}</p>}
      </Shown>
      <div className="game-side">
        <Purse gold={gold} />
        <div className="ui-tiles sh-all">
          {wares.map((ware, n) => (
            <Tile key={`${ware.item} ${ware.qty}`} on={ware === one} onClick={() => setLooksAt(n)}>
              <Icon name={ware.not ? 'lock' : ITEMS[ware.item].mark} size="1.75rem" />
              <b>{ware.qty > 1 ? amountOf(ware.item, ware.qty) : ITEMS[ware.item].name}</b>
              <small>{ware.not ?? `${costOf(ware)} gold`}</small>
            </Tile>
          ))}
        </div>
      </div>
    </div>
  );
}

const SOLD = Object.keys(SELL_PRICES) as ItemId[];

export function ToSell({ onSold }: { onSold: () => void }) {
  const stock = useGameStore((s) => s.inventory), haggler = useHaggler(), market = useMarket(), worth = useWorth(), { sellItem } = useGameStore.getState();
  const mine = SOLD.filter((id) => (stock[id] ?? 0) > 0), [looksAt, setLooksAt] = useState(mine[0]);
  const one = looksAt ?? mine[0], get = (id: ItemId, many: number) => sellQuote(SELL_PRICES[id]! * worth(id), many, market(id), haggler);
  if (!one) return <><Purse gold={stock.gold ?? 0} /><p>You have nothing that a merchant would buy.</p></>;
  const have = stock[one] ?? 0, moved = marketWords(market(one)), here = worthWords(worth(one));
  return (
    <div className="game-two">
      <Shown
        key={one} picture={<GoodPicture id={one} />} name={ITEMS[one].name} told="What it is for"
        does={(
          <div className="shown-does">
            <p role="status">You have {have ? amountOf(one, have) : 'none left'}.</p>
            <Button mark="coin" disabled={!have} onClick={() => { sellItem(one, 1); onSold(); }}>Sell one for {get(one, 1)} gold</Button>
            {have > 1 && <Button mark="coin" onClick={() => { sellItem(one, have); onSold(); }}>Sell all for {get(one, have)} gold</Button>}
          </div>
        )}
      >
        {usesOf(one).map((words) => <p key={words}>{words}</p>)}
        {here && <p>{here}</p>}
        {moved && <p>{moved}</p>}
      </Shown>
      <div className="game-side">
        <Purse gold={stock.gold ?? 0} />
        <Part title="What you can sell">
          {mine.length ? (
            <div className="ui-tiles sh-all">
              {mine.map((id) => (
                <Tile key={id} on={id === one} onClick={() => setLooksAt(id)}>
                  <Icon name={ITEMS[id].mark} size="1.75rem" /><b>{amountOf(id, stock[id]!)}</b><small>{get(id, 1)} gold each</small>
                </Tile>
              ))}
            </div>
          ) : <p>You have sold all that a merchant would buy.</p>}
        </Part>
      </div>
    </div>
  );
}
