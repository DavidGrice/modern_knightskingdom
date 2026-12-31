'use client';
// The living chessboard as one sees it from above, for whoever plays against Old Wystan (game/chess/yours.ts): one chooses somebody
// of one's own, and then the square they are to go to. The window shuts then, for they walk it, and that is what there is to see.
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ask, Button, cls, Part, Tile } from '@/components/ui/kit';
import { living } from '@/game/chess/board';
import { comesAllTheWay, newMatch, type Man, type Match } from '@/game/chess/match';
import { nameOfPiece } from '@/game/chess/people';
import type { Kind, Side } from '@/game/chess/position';
import { WYSTAN } from '@/game/chess/yours';
import { useGameStore } from '@/game/store/gameStore';
import { aName, capital } from '@/lib/words';
import GameWindow, { useLetGo } from '../GameWindow';
import { useReading } from '../useReading';
import { MEN } from './men';

/** what a pawn may become who has come all the way, and the letter it is written down with */
const FINER: readonly { kind: Kind; letter: string }[] = [{ kind: 'queen', letter: 'q' }, { kind: 'rook', letter: 'r' }, { kind: 'bishop', letter: 'b' }, { kind: 'knight', letter: 'n' }];
const WORTH: readonly Kind[] = ['queen', 'rook', 'bishop', 'knight', 'pawn', 'king'];

/** all the squares from the top left to the bottom right, as somebody sees them who sits on that side */
const squaresFor = (side: Side): string[] => {
  const all = Array.from({ length: 64 }, (_, i) => 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8)));
  return side === 'white' ? all : all.reverse();
};

function Piece({ kind, side }: { kind: Kind; side: Side }) {
  const { body, cut } = MEN[kind];
  return <svg className={cls('ch-man', side)} viewBox="0 0 24 24" aria-hidden="true"><path d={body} />{cut && <path className="cut" d={cut} />}</svg>;
}

/** how they will stand once they are in their places: whatever goes on there until then is no game of the player's */
const BEFORE = newMatch();
/** the state of it all, as the board has it */
function lookAt() {
  const { board } = living;
  if (!board?.yours) return null;
  const { match, yours, isYourMove, isBeginning, areAsleep, over, hasGivenUp } = board;
  return { match: isBeginning ? BEFORE : match, side: yours.side, isYourMove, isBeginning, areAsleep, isOver: !isBeginning && (!!over || !!match.end || hasGivenUp) };
}
type Seen = NonNullable<ReturnType<typeof lookAt>>;

/** what goes on there, in a sentence or two */
function wordsOf({ match, side, isYourMove, isBeginning, areAsleep, isOver }: Seen): string {
  if (isOver) return 'This game is over.';
  if (isBeginning && !areAsleep) return 'They are on their way to their places.';
  if (areAsleep) return 'It is night, and all of them are asleep on their squares. The game goes on in the morning.';
  if (isYourMove) return `${match.check ? 'Check! Your king is in danger. ' : ''}It is your move. You play ${side}.`;
  return `${WYSTAN} thinks about his move.`;
}

/** the last move, as one would tell it */
function lastMove(match: Match, side: Side): string | null {
  const deed = match.deeds.at(-1);
  if (!deed) return null;
  const who = deed.who.startsWith(side) ? 'You' : WYSTAN;
  if (deed.along) return `${who} had the king and a tower change places.`;
  return `${who} sent ${nameOfPiece(deed.who)} from ${deed.from} to ${deed.to}${deed.takes ? `, and ${nameOfPiece(deed.takes.who)} had to leave` : ''}.${deed.becomes ? ` ${nameOfPiece(deed.who)} is ${aName(deed.becomes)} now.` : ''}`;
}

export default function ChessWindow() {
  const seen = useReading(lookAt, 150);
  return (
    <GameWindow title="Chessboard" className="game-still">
      {seen ? <Game {...seen} /> : <p>Nobody plays against you here just now. {WYSTAN} is always glad of a game.</p>}
    </GameWindow>
  );
}

function Game(seen: Seen) {
  const { match, side, isYourMove } = seen, setPanel = useGameStore((s) => s.setPanel);
  const [chosen, setChosen] = useState<string | null>(null), [goesTo, setGoesTo] = useState<string | null>(null);
  const on = (square: string | null): Man | undefined => match.men.find(({ at }) => at !== null && at === square);
  // (whoever was chosen is no longer, once the game has gone on without it)
  const man = isYourMove && on(chosen)?.side === side ? on(chosen) : undefined, ways = (man && match.ways.get(man.at!)) ?? [], asks = man && goesTo && ways.includes(goesTo) ? goesTo : null;
  const letGo = () => { if (asks) setGoesTo(null); else setChosen(null); };
  useLetGo(man ? letGo : null);

  const send = (move: string) => { if (living.board?.send(move)) setPanel('none'); };
  const press = (square: string) => {
    if (!man || !ways.includes(square)) { setGoesTo(null); setChosen(square === chosen ? null : square); }
    else if (comesAllTheWay(match, man.at!, square)) setGoesTo(square);
    else send(man.at! + square);
  };
  const givesUp = async () => {
    if (await ask({ title: 'Give up?', words: `Your king lies down, and ${WYSTAN} has won this game.`, yes: 'Give up', danger: true })) { living.board?.giveUp(); setPanel('none'); }
  };
  const last = lastMove(match, side), canGiveUp = !seen.isOver && !seen.isBeginning;
  return (
    <div className="game-two ch-two">
      <Squares match={match} side={side} chosen={man?.at ?? null} ways={ways} isOpen={isYourMove} onPress={press} />
      <div className="game-side ch-side">
        <p aria-live="polite">{wordsOf(seen)}</p>
        {asks && man ? (
          <Part title={`What is ${nameOfPiece(man.id)} to become?`}>
            <div className="ui-tiles ch-finer">
              {/* (the keyboard goes on there, and it is read out) */}
              {FINER.map(({ kind, letter }, i) => <Tile key={kind} ref={i ? undefined : (tile) => tile?.focus()} on={false} onClick={() => send(man.at! + asks + letter)}><Piece kind={kind} side={side} /><b>{capital(kind)}</b></Tile>)}
            </div>
          </Part>
        ) : isYourMove && <p>{man ? `Where is ${nameOfPiece(man.id)} to go? The squares that are open to a ${man.kind} are marked.` : 'Choose who is to go.'}</p>}
        {last && <p>{last}</p>}
        <Taken match={match} side={side} />
        {canGiveUp && <Button kind="quiet" mark="flag" onClick={givesUp}>Give up</Button>}
      </div>
    </div>
  );
}

/** the nearest square one can press, from one of them on in the way of an arrow key: in the same row, if there is one */
function nextTo(board: HTMLElement, from: HTMLElement, [dx, dz]: readonly [number, number]): HTMLElement | null {
  const all = [...board.querySelectorAll<HTMLButtonElement>('button')], at = (one: Element) => { const i = all.indexOf(one as HTMLButtonElement); return [i % 8, Math.floor(i / 8)]; };
  const [x, z] = at(from), far = (one: Element) => { const [ox, oz] = at(one), along = (ox - x) * dx + (oz - z) * dz, aside = Math.abs((ox - x) * dz) + Math.abs((oz - z) * dx); return along > 0 ? along + 8 * aside : Infinity; };
  const best = all.filter((one) => !one.disabled).reduce<HTMLElement | null>((a, b) => (far(b) < (a ? far(a) : Infinity) ? b : a), null);
  return best;
}
const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function Squares({ match, side, chosen, ways, isOpen, onPress }: {
  match: Match; side: Side; chosen: string | null; ways: readonly string[]; isOpen: boolean; onPress: (square: string) => void;
}) {
  const board = useRef<HTMLDivElement>(null), last = match.deeds.at(-1), was = useRef(chosen);
  // whoever is on a square that can no longer be pressed goes on from the one they had chosen, or from any that can, for on such a
  // one the keyboard is nowhere (before the browser notices)
  useLayoutEffect(() => {
    const own = board.current!, at = document.activeElement as HTMLButtonElement | null, before = was.current;
    was.current = chosen;
    if (!at?.disabled || !own.contains(at)) return;
    const open = [...own.querySelectorAll<HTMLButtonElement>('button')].filter((it) => !it.disabled);
    (open.find((it) => it.dataset.at === before) ?? open[0] ?? own).focus();
  });
  const byKey = (e: KeyboardEvent) => {
    const way = ARROWS[e.key], from = (e.target as HTMLElement).closest('button');
    if (!way || !from || !board.current) return;
    e.preventDefault();
    nextTo(board.current, from, way)?.focus();
  };
  return (
    <div className="ch-view">
      <div ref={board} className="ch-board" role="group" aria-label="The board" tabIndex={-1} onKeyDown={byKey}>
        {squaresFor(side).map((square, i) => {
          const man = match.men.find(({ at }) => at === square), isWay = ways.includes(square), isOwn = man?.side === side;
          const name = man && `${nameOfPiece(man.id)}, ${isOwn ? `your ${man.kind}` : `a ${man.side} ${man.kind}`}`;
          return (
            <button
              key={square}
              type="button"
              data-at={square}
              className={cls(
                'ch-square', (square.charCodeAt(0) + Number(square[1])) % 2 ? 'light' : 'dark', square === chosen && 'on', isWay && 'way', isWay && man && 'takes',
                (square === last?.from || square === last?.to) && 'last', match.check && man?.kind === 'king' && man.side === match.turn && 'check',
              )}
              // (whoever cannot go anywhere cannot be chosen either, so that the keyboard and a gamepad stop only where there is something to do)
              disabled={!isOpen || !(isWay || (isOwn && match.ways.has(square)))}
              aria-pressed={isOwn ? square === chosen : undefined}
              aria-label={`${square}: ${name ?? 'nobody'}${isWay ? ', open to them' : ''}`}
              onClick={() => onPress(square)}
            >
              {i % 8 === 0 && <i className="row">{square[1]}</i>}
              {i > 55 && <i className="file">{square[0]}</i>}
              {man && <Piece kind={man.kind} side={man.side} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** who has had to leave the board, of each side */
function Taken({ match, side }: { match: Match; side: Side }) {
  const of = (which: Side) => match.men.filter((man) => man.side === which && !man.at).sort((a, b) => WORTH.indexOf(a.kind) - WORTH.indexOf(b.kind));
  const rows = [{ title: 'Your people beside the board', men: of(side) }, { title: 'His people beside the board', men: of(side === 'white' ? 'black' : 'white') }].filter(({ men }) => men.length);
  return rows.map(({ title, men }) => (
    <Part key={title} title={title}>
      <ul className="ch-taken">{men.map((man) => <li key={man.id}><Piece kind={man.kind} side={man.side} /><span className="ui-unseen">{nameOfPiece(man.id)}, {aName(man.kind)}</span></li>)}</ul>
    </Part>
  ));
}
