'use client';
// The one thing that a window shows while its side has all there are: its picture, its name, what there is to say of it (that
// scrolls where it is more than there is room for), and under it what is to be done with it.
import { useState, type ReactNode } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { brickFor, brickLabel } from '@/game/data/brickResources';
import { ITEMS } from '@/game/data/items';
import type { ItemId } from '@/game/types';
import type { MarkName } from '@/lib/marks';

/** `told`: what the words under it are about, for whoever comes to them with the keyboard or a gamepad. */
export default function Shown({ picture, name, told, children, does }: { picture: ReactNode; name: ReactNode; told: string; children: ReactNode; does?: ReactNode }) {
  return (
    <div className="shown">
      {picture}
      <h2 className="ui-head">{name}</h2>
      <div className="shown-told" role="group" aria-label={told} tabIndex={0}>{children}</div>
      {does}
    </div>
  );
}

export const Marked = ({ mark }: { mark: MarkName }) => <div className="shown-picture"><Icon name={mark} size="100%" /></div>;

/** A good that is one of the original's own pieces is shown as that, with its name; where there is no picture of it, by its mark
 *  like any other. */
export function GoodPicture({ id }: { id: ItemId }) {
  const [lost, setLost] = useState(false), piece = lost ? null : brickFor(id);
  if (!piece) return <Marked mark={ITEMS[id].mark} />;
  return (
    <figure className="shown-picture">
      <img src={piece.thumb} alt="" draggable={false} onError={() => setLost(true)} />
      <figcaption className="ui-note">{brickLabel(id, ITEMS[id].name)}</figcaption>
    </figure>
  );
}
