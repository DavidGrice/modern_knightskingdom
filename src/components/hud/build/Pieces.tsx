'use client';
// All the pieces there are to build with, kind by kind or by their name: a press on one takes it in hand, or says what it waits for.
import { useMemo, useState } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { Field, Setting, Switch, Tile } from '@/components/ui/kit';
import { campaignGift } from '@/game/campaign';
import { goodsWords } from '@/game/data/items';
import { missingText } from '@/game/repair';
import { useGameStore } from '@/game/store/gameStore';
import type { Buildable } from '@/game/types';
import { KINDS, offered, pieceLock, type Kind } from './offers';
import PiecePicture from './PiecePicture';

export default function Pieces({ locked, onLocked }: { locked: string | null; onLocked: (piece: string | null) => void }) {
  const inHand = useGameStore((s) => s.buildSelection), stock = useGameStore((s) => s.inventory), buildings = useGameStore((s) => s.buildings), destination = useGameStore((s) => s.destination);
  const unlocks = useGameStore((s) => s.unlocks), builtSets = useGameStore((s) => s.builtSets), campaign = useGameStore((s) => s.campaign), { canAfford, setBuildSelection, setBlueprintSelection } = useGameStore.getState();
  const [kind, setKind] = useState<Kind>('essentials'), [asked, setAsked] = useState(''), [only, setOnly] = useState(false);
  const all = useMemo(() => offered(kind, asked, destination).map((b) => {
    const lock = pieceLock(b, unlocks, builtSets, destination), free = !!campaignGift(destination, campaign, b.id, buildings);
    return { b, lock, free, can: !lock && (free || canAfford(b.cost)) };
  }), [kind, asked, destination, unlocks, builtSets, campaign, buildings, stock]);
  const seen = only ? all.filter(({ can }) => can) : all;
  const press = ({ id }: Buildable, lock: string | null) => {
    onLocked(lock && locked !== id ? id : null);
    setBlueprintSelection(null);
    setBuildSelection(lock || inHand === id ? null : id);
  };
  return (
    <>
      <Field label="Search" type="search" value={asked} onChange={(e) => setAsked(e.target.value)} />
      <Setting name="Only what I have enough for"><Switch on={only} onChange={setOnly} /></Setting>
      {!asked.trim() && (
        <div className="ui-tiles build-kinds" role="group" aria-label="Kinds of pieces">
          {KINDS.map(({ id, name, mark }) => <Tile key={id} on={id === kind} onClick={() => setKind(id)}><Icon name={mark} size="1.25rem" /><small>{name}</small></Tile>)}
        </div>
      )}
      {seen.length ? (
        <div className="ui-tiles build-all" role="group" aria-label="Pieces">
          {seen.map(({ b, lock, free, can }) => (
            <Tile key={b.id} on={b.id === inHand || b.id === locked} onClick={() => press(b, lock)}>
              <PiecePicture piece={b} />
              <b>{b.name}</b>
              <small>{lock ? <><Icon name="lock" size="1em" />Not open yet</> : free ? 'Free there' : can ? goodsWords(b.cost) : `You need ${missingText(b.cost, stock)}`}</small>
            </Tile>
          ))}
        </div>
      ) : <p>{asked.trim() ? 'There is no piece by that name.' : 'You have not enough for any of these.'}</p>}
    </>
  );
}
