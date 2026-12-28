'use client';
import { useState, type CSSProperties } from 'react';
import { COLOUR_NAMES, LIVERIES, type Limbs } from '@/game/data/colours';
import { Part, Seg, Swatch, Tile } from '../../ui/kit';
import { useColours } from '../useColours';

const LIMBS = [
  { id: 'armColor', name: 'Arms' }, { id: 'handColor', name: 'Hands' }, { id: 'hipColor', name: 'Hips' }, { id: 'legColor', name: 'Legs' },
] as const;

/** The colours of a figure's limbs: which of them, and one of `paints` for it; or all four at once. */
export default function Paints({ paints, limbs, onPaint }: {
  paints: readonly number[];
  limbs: Limbs;
  onPaint: (change: Partial<Limbs>) => void;
}) {
  const css = useColours();
  const [limb, setLimb] = useState<keyof Limbs>('armColor');
  return (
    <>
      <div className="paints-of">
        <Seg label="What to color" options={LIMBS.map(({ id, name }) => ({ id, name, colour: css(limbs[id]) }))} value={limb} onPick={setLimb} />
        <span aria-live="polite">{COLOUR_NAMES[limbs[limb]]}</span>
      </div>
      <div className="ui-swatches paints">
        {paints.map((number) => (
          <Swatch key={number} colour={css(number)} name={COLOUR_NAMES[number]} on={limbs[limb] === number} onPick={() => onPaint({ [limb]: number })} />
        ))}
      </div>
      <Part title="Wear the colors of">
        <div className="ui-tiles liveries">
          {LIVERIES.map(({ name, ...worn }) => (
            <Tile key={name} on={LIMBS.every(({ id }) => limbs[id] === worn[id])} onClick={() => onPaint(worn)}>
              <Livery colours={LIMBS.map(({ id }) => css(worn[id]))} />
              <b>{name}</b>
            </Tile>
          ))}
        </div>
      </Part>
    </>
  );
}

/** A figure in small, its limbs in their colours. */
function Livery({ colours: [arms, hands, hips, legs] }: { colours: string[] }) {
  return (
    <svg className="livery" viewBox="0 0 24 24" style={{ '--arms': arms, '--hands': hands, '--hips': hips, '--legs': legs } as CSSProperties} aria-hidden="true">
      <path className="rest" d="M9.2 1.6h5.6v5.6H9.2zM8.4 7.6h7.2l1.2 7.2H7.2z" />
      <path className="arms" d="M8 7.8 6 9.2l-1.7 4.6 1.9.7 1.4-3.6zM16 7.8l2 1.4 1.7 4.6-1.9.7-1.4-3.6z" />
      <path className="hands" d="M3.6 14.2h2.6v2.4H3.6zM17.8 14.2h2.6v2.4h-2.6z" />
      <path className="hips" d="M7.2 15.2h9.6v1.8H7.2z" />
      <path className="legs" d="M7.2 17.4h4.5v5.4H7.2zM12.3 17.4h4.5v5.4h-4.5z" />
    </svg>
  );
}
