'use client';
// A riddle of the First Builders' Field (game/wilds/field/riddles.ts), for whoever bends over its table: one chooses a brick, turns it,
// and presses the stud that it is to lie on. A brick that lies there comes back into the hand when it is pressed.
import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Button, cls, Part } from '@/components/ui/kit';
import { useGameStore } from '@/game/store/gameStore';
import { atTable } from '@/game/wilds/field/now';
import { HUES, isCut, isSolved, pieceOn, placeFor, RIDDLE_BY_ID, sizeLaid, type Laid, type Placed, type Riddle } from '@/game/wilds/field/riddles';
import GameWindow, { useLetGo } from '../GameWindow';

const hue = (piece: number): CSSProperties => ({ '--rd': HUES[piece % HUES.length] } as CSSProperties);
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** a brick from above, stud by stud */
const Brick = ({ piece, w, d, at }: { piece: number; w: number; d: number; at?: CSSProperties }) => (
  <span className="rd-brick" style={{ ...hue(piece), '--w': w, '--d': d, ...at } as CSSProperties} aria-hidden="true">{Array.from({ length: w * d }, (_, i) => <i key={i} />)}</span>
);

export default function RiddleWindow() {
  const riddle = RIDDLE_BY_ID[atTable.id];
  return <GameWindow title={riddle.name} className="game-still"><Table riddle={riddle} /></GameWindow>;
}

function Table({ riddle }: { riddle: Riddle }) {
  const { pieces, shape } = riddle, wide = shape[0].length, solveRiddle = useGameStore((s) => s.solveRiddle), setPanel = useGameStore((s) => s.setPanel);
  const [laid, setLaid] = useState<Laid>(() => pieces.map(() => null)), [chosen, setChosen] = useState<number | null>(null), [across, setAcross] = useState(false), [said, setSaid] = useState<string | null>(null);
  const table = useRef<HTMLDivElement>(null);
  useLetGo(chosen === null ? null : () => setChosen(null));
  const put = (piece: number, at: Placed | null) => setLaid(laid.map((was, i) => (i === piece ? at : was)));
  const choose = (piece: number) => { setSaid(null); setChosen(piece === chosen ? null : piece); };

  const press = (x: number, z: number) => {
    const there = pieceOn(riddle, laid, x, z);
    if (there >= 0) { // back into the hand, the way it lay
      setAcross(laid[there]!.across);
      put(there, null);
      setChosen(there);
      setSaid(null);
      return;
    }
    if (chosen === null) { setSaid('Choose a brick first.'); return; }
    const at = placeFor(riddle, laid, chosen, x, z, across);
    if (!at) { setSaid('It does not fit there.'); return; }
    const now = laid.map((was, i) => (i === chosen ? at : was));
    setLaid(now);
    setSaid(null);
    // (the next one that is as large goes on from there, and otherwise one chooses anew)
    const { w, d } = pieces[chosen], next = pieces.findIndex((one, i) => !now[i] && one.w === w && one.d === d);
    setChosen(next < 0 ? null : next);
    if (isSolved(now)) { solveRiddle(riddle.id); setPanel('none'); }
  };
  const byKey = (e: KeyboardEvent) => {
    const way = ARROWS[e.key], from = (e.target as HTMLElement).closest('button');
    if (!way || !from || !table.current) return;
    e.preventDefault();
    const all = [...table.current.querySelectorAll('button')], at = (one: HTMLElement) => [Number(one.dataset.x), Number(one.dataset.z)], [x, z] = at(from);
    const far = (one: HTMLElement) => { const [ox, oz] = at(one), along = (ox - x) * way[0] + (oz - z) * way[1]; return along > 0 ? along + 8 * Math.abs((ox - x) * way[1] + (oz - z) * way[0]) : Infinity; };
    const next = all.reduce<HTMLElement | null>((best, one) => (far(one) < (best ? far(best) : Infinity) ? one : best), null);
    next?.focus();
  };
  const left = laid.filter((at) => !at).length;
  return (
    <div className="game-two rd-two">
      <div className="rd-view">
        <div ref={table} className="rd-table" role="group" aria-label="The table" style={{ '--cols': wide, '--rows': shape.length } as CSSProperties} onKeyDown={byKey}>
          {shape.flatMap((row, z) => [...row].map((_, x) => {
            if (!isCut(riddle, x, z)) return null;
            const there = pieceOn(riddle, laid, x, z), what = there < 0 ? 'bare' : `a brick of ${sizeLaid(pieces[there], false).join(' by ')}`;
            return (
              <button
                key={`${x} ${z}`} type="button" data-x={x} data-z={z} className={cls('rd-stud', there < 0 && 'bare')} style={{ gridArea: `${z + 1} / ${x + 1}` }}
                aria-label={`Row ${z + 1}, stud ${x + 1}: ${what}`} onClick={() => press(x, z)}
              />
            );
          }))}
          {laid.map((at, i) => {
            if (!at) return null;
            const [w, d] = sizeLaid(pieces[i], at.across);
            return <Brick key={i} piece={i} w={w} d={d} at={{ gridArea: `${at.z + 1} / ${at.x + 1} / span ${d} / span ${w}` }} />;
          })}
        </div>
      </div>
      <div className="game-side rd-side">
        <p>A shape is cut into the stone. Cover all of it with these bricks, and use every one.</p>
        <Part title={left ? 'Your bricks' : 'All bricks are laid'}>
          <div className="rd-hand">
            {pieces.map(({ w, d }, i) => {
              if (laid[i]) return null;
              const isChosen = i === chosen, [pw, pd] = sizeLaid({ w, d }, isChosen && across);
              return (
                <button key={i} type="button" className={cls('rd-pick', isChosen && 'on')} aria-pressed={isChosen} aria-label={`A brick of ${w} by ${d}`} onClick={() => choose(i)}>
                  <Brick piece={i} w={pw} d={pd} />
                </button>
              );
            })}
          </div>
        </Part>
        <p aria-live="polite" className="rd-said">{said ?? (chosen === null ? 'Choose a brick.' : 'Press the stud where it is to lie.')}</p>
        <div className="rd-acts">
          <Button mark="turn" disabled={chosen === null} onClick={() => setAcross(!across)}>Turn it</Button>
          <Button kind="quiet" mark="back" disabled={left === pieces.length} onClick={() => { setLaid(pieces.map(() => null)); setChosen(null); setSaid(null); }}>Clear the table</Button>
        </div>
      </div>
    </div>
  );
}
