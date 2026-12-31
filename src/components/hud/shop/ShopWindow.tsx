'use client';
// The merchant's: what one can sell him, and what he has to sell.
import { useState } from 'react';
import { Tabs } from '@/components/ui/kit';
import { BUY_OFFERS } from '@/game/data/trade';
import { useGameStore } from '@/game/store/gameStore';
import GameWindow from '../GameWindow';
import { ToBuy, ToSell } from './Wares';

const TABS = [{ id: 'sell', name: 'Sell', mark: 'sack' }, { id: 'buy', name: 'Buy', mark: 'coin' }] as const;

export default function ShopWindow() {
  const [page, setPage] = useState<(typeof TABS)[number]['id']>('sell'), { buyOffer } = useGameStore.getState();
  return (
    <GameWindow title="The merchant" page={page} className="game-still" tabs={<Tabs tabs={TABS} on={page} onPick={setPage} label="The merchant" />}>
      {page === 'sell' ? <ToSell /> : <ToBuy wares={BUY_OFFERS} onBuy={({ item, qty, price }) => buyOffer(item, qty, price)} />}
    </GameWindow>
  );
}
