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

export interface Seeks { kind: Kind; asked: string; /** only what there is enough for */ only: boolean }

export default function Pieces({ seeks: { kind, asked, only }, onSeek }: { seeks: Seeks; onSeek: (more: Partial<Seeks>) => void }) {
  const inHand = useGameStore((s) => s.buildSelection), stock = useGameStore((s) => s.inventory), destination = useGameStore((s) => s.destination), unlocks = useGameStore((s) => s.unlocks), builtSets = useGameStore((s) => s.builtSets);
  // (what Richard gives, on a ground of his alone. Told as one string: what has been built changes twice a second while somebody builds)
  const gifts = useGameStore((s) => (s.destination?.startsWith('challenge-') ? offered(kind, asked, s.destination).filter(({ id }) => campaignGift(s.destination, s.campaign, id, s.buildings)).map(({ id }) => id).join() : ''));
  const { canAfford, setBuildSelection, setBlueprintSelection } = useGameStore.getState(), [locked, setLocked] = useState<string | null>(null);
  const all = useMemo(() => offered(kind, asked, destination).map((b) => {
    const lock = pieceLock(b, unlocks, builtSets, destination), free = gifts.split(',').includes(b.id);
    return { b, lock, free, can: !lock && (free || canAfford(b.cost)) };
  }), [kind, asked, destination, unlocks, builtSets, gifts, stock]);
  const seen = only ? all.filter(({ can }) => can) : all;
  const press = ({ id }: Buildable, lock: string | null) => {
    setLocked(lock && locked !== id ? id : null);
    setBlueprintSelection(null);
    setBuildSelection(lock || inHand === id ? null : id);
  };
  return (
    <>
      <div className="build-find">
        <Field label="Search" type="search" value={asked} onChange={(e) => onSeek({ asked: e.target.value })} />
        <Setting name="Only what I have enough for"><Switch on={only} onChange={(on) => onSeek({ only: on })} /></Setting>
      </div>
      {!asked.trim() && (
        <div className="ui-tiles build-kinds" role="group" aria-label="Kinds of pieces">
          {KINDS.map(({ id, name, mark }) => <Tile key={id} on={id === kind} onClick={() => onSeek({ kind: id })}><Icon name={mark} size="1.25rem" /><small>{name}</small></Tile>)}
        </div>
      )}
      {seen.length ? (
        <div className="ui-tiles build-all" role="group" aria-label="Pieces">
          {seen.map(({ b, lock, free, can }) => (
            <Tile key={b.id} on={b.id === inHand || b.id === locked} onClick={() => press(b, lock)}>
              <PiecePicture piece={b} />
              <b>{b.name}</b>
              <small>{lock ? <><Icon name="lock" size="1em" />{b.id === locked ? lock : 'Not open yet'}</> : free ? 'Free there' : can ? goodsWords(b.cost) : `You need ${missingText(b.cost, stock)}`}</small>
            </Tile>
          ))}
        </div>
      ) : <p>{all.length ? 'You can build none of these just now.' : 'There is no piece by that name.'}</p>}
    </>
  );
}
