'use client';
// What the player has of the five things they gather most and spend most; everything else lies in the satchel.
import { useState } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { ITEMS } from '@/game/data/items';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';

const GOODS = ['wood', 'stone', 'iron_bar', 'herb', 'gold'] as const satisfies readonly ItemId[];

function Good({ id }: { id: (typeof GOODS)[number] }) {
  const { name, mark } = ITEMS[id];
  const many = useGameStore((s) => s.inventory[id] ?? 0);
  // the number beats once whenever it changes (it is put into the page anew: a motion begins with the thing that moves)
  const [was, setWas] = useState(many), [beat, setBeat] = useState(0);
  if (many !== was) {
    setWas(many);
    setBeat(beat + 1);
  }
  return (
    <li>
      {mark && <Icon name={mark} />}
      <b key={beat} className={beat ? 'beats' : undefined}>{many.toLocaleString()}</b>
      <span className="ui-unseen">{name}</span>
    </li>
  );
}

export default function Goods() {
  return <ul className="ui-plate ui-goods">{GOODS.map((id) => <Good key={id} id={id} />)}</ul>;
}
