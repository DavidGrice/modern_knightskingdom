'use client';
// The orders for one's defenders, all round a middle that tells what the chosen one does. It is there as long as its key is held, and
// the mouse goes to one of them without the view being let go of (game/commandWheel.ts); whoever plays with their fingers opens it by a
// button and presses one.
import { useEffect, type CSSProperties } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { Card, Tile } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { closeWheel, commandWheel } from '@/game/commandWheel';
import { DEFENDER_ORDERS, giveDefenderOrder } from '@/game/data/defenderOrders';
import { inPlay } from '@/game/inPlay';
import { useGameStore } from '@/game/store/gameStore';
import { counted } from '@/lib/words';
import { useTouchPlay } from './TouchControls';
import { useReading } from './useReading';
import { guardsHome } from '@/game/data/villagers';

export default function OrderWheel() {
  const { open, choice } = useReading(() => ({ open: commandWheel.open, choice: commandWheel.choice }), 40), named = useControlNames();
  const defenders = useGameStore((s) => s.villagers.filter(guardsHome).length), chosen = DEFENDER_ORDERS[choice];
  // (one that a finger has opened has no key that comes up: it goes with whatever takes its place)
  const here = useGameStore((s) => (inPlay(s) ? s.destination ?? 'home' : null)), touch = useTouchPlay();
  useEffect(() => closeWheel, [here]);
  if (!open) return null;
  const give = (order: number) => { closeWheel(); giveDefenderOrder(order); };
  return (
    <div className="wheel" role="group" aria-label="Orders for your defenders">
      <Card title={chosen?.label ?? 'Orders'} className="wheel-hub">
        <p role="status">{chosen?.desc ?? (defenders ? `${touch ? 'Tap an order' : 'Point at an order'}. You have ${counted(defenders, 'defender')}.` : named('You have no defenders yet. Give somebody that job in the roster ({roster}).'))}</p>
      </Card>
      {DEFENDER_ORDERS.map(({ id, label, mark }, n) => {
        const angle = (n / DEFENDER_ORDERS.length) * Math.PI * 2; // (the first at the top, and on as a clock goes: as the mouse is read)
        return <Tile key={id} on={n === choice} style={{ '--x': Math.sin(angle), '--y': -Math.cos(angle) } as CSSProperties} onClick={() => give(n)}><Icon name={mark} size="1.75rem" /><b>{label}</b></Tile>;
      })}
    </div>
  );
}
