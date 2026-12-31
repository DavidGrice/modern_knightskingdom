'use client';
// The merchant's, or the market of a place away from home: what one can sell there, and what there is to buy.
import { useState } from 'react';
import { Tabs } from '@/components/ui/kit';
import { BUY_OFFERS } from '@/game/data/trade';
import { hasMarket, MARKETS } from '@/game/data/markets';
import { nameOfPlace } from '@/game/garrisons';
import { useGameStore } from '@/game/store/gameStore';
import GameWindow from '../GameWindow';
import { ToBuy, ToSell } from './Wares';

const TABS = [{ id: 'sell', name: 'Sell', mark: 'sack' }, { id: 'buy', name: 'Buy', mark: 'coin' }] as const;

export default function ShopWindow() {
  const [page, setPage] = useState<(typeof TABS)[number]['id']>('sell'), { buyOffer, destination } = useGameStore.getState();
  const title = hasMarket(destination) ? `The market at ${nameOfPlace(destination)}` : 'The merchant', wares = hasMarket(destination) ? MARKETS[destination].sells : BUY_OFFERS;
  return (
    <GameWindow title={title} page={page} className="game-still" tabs={<Tabs tabs={TABS} on={page} onPick={setPage} label={title} />}>
      {page === 'sell' ? <ToSell /> : <ToBuy wares={wares} onBuy={({ item, qty, price }) => buyOffer(item, qty, price)} />}
    </GameWindow>
  );
}
