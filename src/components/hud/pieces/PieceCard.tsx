'use client';
// A piece that can be raised or put somewhere: its picture, what it is, what it takes, and the button for it.
import { useState, type ReactNode } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { Button, Card, Steps } from '@/components/ui/kit';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { amountOf } from '@/game/data/items';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import type { MarkName } from '@/lib/marks';

/** `piece`: which of the catalog's it looks like; `not`: why it cannot be done, beside what one lacks for it */
export default function PieceCard({ piece, name, words, cost, does, mark, not, act }: {
  piece: string; name: string; words: ReactNode; cost: Partial<Record<ItemId, number>>; does: string; mark: MarkName; not?: string | null; act: () => void;
}) {
  const stock = useGameStore((s) => s.inventory), { thumb } = BUILDABLE_BY_ID[piece] ?? {}, [lost, setLost] = useState(false);
  const need = Object.entries(cost).map(([id, many]) => ({ id, words: amountOf(id as ItemId, many!), have: stock[id as ItemId] ?? 0, need: many! }));
  return (
    <Card title={name} className="pc-card">
      {thumb && !lost ? <img src={thumb} alt="" className="pc-picture" draggable={false} onError={() => setLost(true)} /> : <Icon name="keep" size="3rem" />}
      <div>
        <p>{not ?? words}</p>
        <Steps steps={need} />
      </div>
      <Button mark={mark} aria-label={`${does}: ${name}`} disabled={!!not || need.some(({ have, need: many }) => have < many)} onClick={act}>{does}</Button>
    </Card>
  );
}
