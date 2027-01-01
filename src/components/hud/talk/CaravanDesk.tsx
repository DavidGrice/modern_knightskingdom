'use client';
// What a caravan is to carry, how much of it, and whether it is guarded on its way.
import { useState } from 'react';
import { CARAVAN_CAP_PER_CART, CARAVAN_INSURANCE_RATE, CARAVAN_MAX_CARTS, caravanQuoteGold, caravanTradeableItems } from '@/game/data/caravan';
import { goodName, ITEMS } from '@/game/data/items';
import { useGameStore } from '@/game/store/gameStore';
import type { FigureLook, ItemId } from '@/game/types';
import { traderSays } from '@/game/villageVoices';
import { worthIn } from '@/game/war';
import { clamp } from '@/lib/math';
import Icon from '../../ui/icons/Icon';
import { Setting, Slider, Switch, Tile } from '../../ui/kit';
import { useHaggler } from '../shared/useHaggler';
import TalkFrame from './TalkFrame';
import { caravanWords } from './topics';

export default function CaravanDesk({ from, to, back, ...frame }: {
  from: string; to: string; back: () => void; where: string; who: { name: string; look: FigureLook; what?: string }; onClose: () => void;
}) {
  const st = useGameStore(), { inventory: stock } = st, haggler = useHaggler();
  const [good, setGood] = useState<ItemId | null>(null), [wants, setWants] = useState(Infinity), [guarded, setGuarded] = useState(false);
  const carts = Math.min(CARAVAN_MAX_CARTS, st.villagers.filter(({ world, gear }) => world === from && gear?.carrier === 'cart').length);
  const goods = caravanTradeableItems(stock), what = good && goods.includes(good) ? good : null;
  const most = Math.min(carts * CARAVAN_CAP_PER_CART, what ? stock[what]! : 0), many = clamp(wants, 1, Math.max(1, most));
  const pays = what ? caravanQuoteGold(what, many, haggler, worthIn(to, what, st)) : 0, guards = Math.ceil(pays * CARAVAN_INSURANCE_RATE), poor = guarded && (stock.gold ?? 0) < guards;
  const { offer, risk } = caravanWords(from, to, st);
  const send = () => { st.dispatchCaravan(from, to, what!, many, guarded); traderSays('road'); back(); };
  return (
    <TalkFrame
      {...frame} page="caravan" words={carts ? offer : 'A caravan needs a cart. Give a Hand Cart to somebody who lives here, in the roster, and ask me again.'}
      answers={[
        ...(what ? [{ words: `Send it off with ${many} ${goodName(what, many)}.`, mark: 'cart' as const, not: poor, act: send }] : []),
        { words: 'Let us talk about something else.', mark: 'back', act: back },
      ]}
    >
      {!!carts && !goods.length && <p>You have nothing that a merchant would buy.</p>}
      {!!carts && !!goods.length && (
        <div className="ui-tiles">
          {goods.map((id) => (
            <Tile key={id} on={id === what} onClick={() => { setGood(id); setWants(Infinity); }}><Icon name={ITEMS[id].mark} size="1.5rem" /><b>{stock[id]}</b><small>{ITEMS[id].name}</small></Tile>
          ))}
        </div>
      )}
      {what && (
        <>
          {most > 1 && <Setting name="How many"><Slider value={many} min={1} max={most} step={1} say={String} onChange={setWants} /></Setting>}
          <Setting name="Guards for the way" hint={`They cost ${guards} gold, and nothing is lost on the road.`}><Switch on={guarded} onChange={setGuarded} /></Setting>
          <p>{`It brings ${pays} gold.`}{guarded ? (poor ? ` You have not enough gold for the guards.` : '') : ` There is a ${risk}`}</p>
        </>
      )}
    </TalkFrame>
  );
}
