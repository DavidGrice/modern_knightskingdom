'use client';
// The merchant's, or the market of a place away from home: what one can sell there, and what there is to buy.
import { useEffect, useState } from 'react';
import { Tabs } from '@/components/ui/kit';
import { BUY_OFFERS } from '@/game/data/trade';
import { hasMarket, MARKETS } from '@/game/data/markets';
import { nameOfPlace } from '@/game/garrisons';
import { useGameStore } from '@/game/store/gameStore';
import { traderSays } from '@/game/villageVoices';
import GameWindow from '../GameWindow';
import { ToBuy, ToSell } from './Wares';

const TABS = [{ id: 'sell', name: 'Sell', mark: 'sack' }, { id: 'buy', name: 'Buy', mark: 'coin' }] as const;

export default function ShopWindow() {
  const [page, setPage] = useState<(typeof TABS)[number]['id']>('sell'), { buyOffer, destination } = useGameStore.getState();
  const title = hasMarket(destination) ? `The market at ${nameOfPlace(destination)}` : 'The merchant', wares = hasMarket(destination) ? MARKETS[destination].sells : BUY_OFFERS;
  // the merchant himself has his word to say on it; whoever keeps a market elsewhere does not
  const says: typeof traderSays = (line) => { if (!hasMarket(destination)) traderSays(line); };
  const turnTo = (to: typeof page) => {
    setPage(to);
    if (to === 'buy' && (useGameStore.getState().inventory.gold ?? 0) < Math.min(...wares.map(({ price }) => price))) says('poor');
  };
  // (a window that was open for no time at all is React's own rehearsal in development: nobody has left)
  useEffect(() => { const since = performance.now(); return () => { if (performance.now() - since > 300) says('bye'); }; }, []);
  return (
    <GameWindow title={title} page={page} className="game-still" tabs={<Tabs tabs={TABS} on={page} onPick={turnTo} label={title} />}>
      {page === 'sell' ? <ToSell onSold={() => says('bought')} /> : <ToBuy wares={wares} onBuy={({ item, qty, price }) => { buyOffer(item, qty, price); says('sold'); }} />}
    </GameWindow>
  );
}
