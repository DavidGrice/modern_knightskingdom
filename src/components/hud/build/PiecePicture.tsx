import { useState } from 'react';
import Icon from '@/components/ui/icons/Icon';
import type { Buildable } from '@/game/types';
import { markOf } from './offers';

/** A piece in small: its picture, or where it has none the mark of its kind. */
export default function PiecePicture({ piece }: { piece: Buildable }) {
  const [lost, setLost] = useState(false);
  if (!piece.thumb || lost) return <Icon name={markOf(piece)} size="2.25rem" />;
  return <img src={piece.thumb} alt="" className="build-picture" loading="lazy" draggable={false} onError={() => setLost(true)} />;
}
