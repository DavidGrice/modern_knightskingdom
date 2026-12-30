'use client';
// The shield one wears: the board to lay plates on, and beside it the hand, what the plates wake, the patterns and the shields.
import { useCallback, useEffect, useLayoutEffect, useRef, type ComponentProps } from 'react';
import { Button, cls, Line, Part, Tile } from '@/components/ui/kit';
import Icon from '@/components/ui/icons/Icon';
import { PATTERN_GIFTS, SHIELD_GIFTS, giftWords } from '@/game/mosaic/gifts';
import type { Laid } from '@/game/mosaic/mosaic';
import { SKILL_IDS, plateOf } from '@/game/mosaic/plates';
import { FIELD } from '@/game/mosaic/read';
import { SHIELDS, SHIELD_IDS, type ShieldId } from '@/game/mosaic/shields';
import { listed } from '@/lib/words';
import { useLetGo } from '../GameWindow';
import Drawn, { type Paint } from './Drawn';
import { canTurn, sizeOf, type Held } from './holding';
import { SKILL_MARKS, paintShield, shieldFit } from './plates';
import { PlatePicture, useBoard, type Boarded } from './ShieldBoard';
import Things from './Things';
import { useLaying, type Laying } from './useLaying';
import type { Steps } from './useSteps';
import { PATTERNS, fieldWords, giftInShort, plateWords, skillName, talentWords, talentsOfSkill } from './words';

export default function ShieldTab({ steps }: { steps: Steps }) {
  const laying = useLaying(steps), { board, grab, take } = useBoard(laying), { held, laid } = laying;
  const root = useRef<HTMLDivElement>(null), turn = useRef(laying.turn);
  turn.current = laying.turn;
  // (what one has pressed may be gone after it: the keyboard goes on at the board, and not at the top of the page)
  useLayoutEffect(() => {
    if (document.activeElement === document.body || document.activeElement?.matches(':disabled')) root.current!.querySelector<HTMLElement>('.ab-canvas')?.focus({ preventScroll: true });
  }, [laid, held]);
  // with a plate in one's hand R turns it, wherever in the window the keyboard is, and a step back lets go of it
  useLetGo(held && (() => laying.hold(null)));
  useEffect(() => {
    if (!held) return;
    const key = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'r' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) turn.current(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [held]);
  return (
    <div ref={root} className="game-two">
      <div className="ab-board">{board}</div>
      <div className="game-side">
        <p className="ab-said" role="status">{laying.said}</p>
        <Hand {...{ laying, grab, take }} />
        <Wakes {...laying} />
        <Patterns {...laying} />
        <Shields {...{ laying }} />
        <Lying {...{ laying, grab, take }} />
      </div>
    </div>
  );
}

/** the rarest first, then as the skills come */
const RARE = { emblem: 0, clasp: 1, won: 2, level: 3 };

interface HandProps { laying: Laying; grab: Boarded['grab']; take: Boarded['take'] }

function Hand({ laying, grab, take }: HandProps) {
  const { hand, held, laid, hold } = laying;
  const plates = [...hand].sort((a, b) => RARE[plateOf(a)!.kind] - RARE[plateOf(b)!.kind]);
  const any = hand.length + Object.keys(laid).length > 0;
  return (
    <Part title={`In your hand (${hand.length})`}>
      <div className="ab-does">
        {held ? <Holding {...laying} /> : (
          <>
            {hand.length > 0 && <Button kind="main" mark="hand" onClick={laying.layRest}>Lay them for me</Button>}
            <Button mark="turn" disabled={!any} onClick={laying.layAnew}>Lay all anew</Button>
            {Object.keys(laid).length > 0 && <Button onClick={laying.takeAllOff}>Take all off</Button>}
          </>
        )}
        <Button kind="quiet" mark="back" disabled={!laying.canUndo} onClick={laying.undo}>Undo</Button>
      </div>
      {!hand.length && <p className="ui-note">Your hand is empty. The next level of a skill brings you a plate, up to its twelfth.</p>}
      {hand.length > 0 && (
        <div className="ab-hand">
          {plates.map((id) => {
            const on = held?.id === id, what = on ? held : { id, turn: 0 };
            return <PlateTile key={id} what={what} on={on} onPointerDown={(e) => grab(e, what)} onClick={(e) => { if (on) hold(null); else if (e.detail) hold(id); else take(id); }} />;
          })}
        </div>
      )}
    </Part>
  );
}

/** The plates that lie, for whoever has no pointer to press them on the board. */
function Lying({ laying: { laid, held, hold }, grab, take }: HandProps) {
  const ids = Object.keys(laid);
  return ids.length > 0 && (
    <Part title={`On your shield (${ids.length})`}>
      <div className="ab-hand">
        {ids.map((id) => <PlateTile key={id} what={{ id, turn: laid[id][2] }} on={held?.id === id} onPointerDown={(e) => grab(e, { id, turn: laid[id][2] })} onClick={() => (held?.id === id ? hold(null) : take(id))} />)}
      </div>
    </Part>
  );
}

function PlateTile({ what, ...rest }: { what: Held } & Pick<ComponentProps<typeof Tile>, 'on' | 'onClick' | 'onPointerDown'>) {
  const [wide, high] = sizeOf(what);
  return (
    <Tile aria-label={plateWords(what.id)} {...rest}>
      <PlatePicture held={what} style={{ width: `${wide * 1.375}rem`, height: `${high * 1.375}rem` }} />
    </Tile>
  );
}

function Holding({ held, laid, turn, lay, findPlace, takeOff, over }: Laying) {
  const { id } = held!;
  return (
    <>
      {over?.gone ? <Button kind="main" mark="pin" onClick={() => lay(over)}>Lay it here</Button> : <Button kind="main" mark="pin" onClick={findPlace}>Find a place for it</Button>}
      {canTurn(id) && <Button mark="turn" onClick={turn}>Turn <kbd className="ui-key">R</kbd></Button>}
      {Object.hasOwn(laid, id) && <Button onClick={() => takeOff(id)}>Take it off</Button>}
    </>
  );
}

/** the seven skills with what their fields count, and the four talents of the one that is looked at */
function Wakes({ reading: { fields }, skill, look, levels }: Laying) {
  const field = fields[skill];
  return (
    <Part title="What it wakes">
      <div className="ab-skills" role="group" aria-label="Skills">
        {SKILL_IDS.map((id) => {
          const { counts, awake } = fields[id];
          return (
            <Tile key={id} on={id === skill} aria-label={`${skillName(id)}: the field counts ${counts}, ${awake} of 4 talents awake`} onClick={() => look(id)}>
              <Icon name={SKILL_MARKS[id]} size="1.5rem" />
              <b>{counts}</b>
              <span className="ab-pips" aria-hidden="true">{FIELD.map((_, i) => <i key={i} className={cls(i < awake && 'on')} />)}</span>
            </Tile>
          );
        })}
      </div>
      <h3 className="ab-head">{skillName(skill)}, level {levels[skill]}</h3>
      <p className="ui-note">{fieldWords(skill, field)} {countWords(field)}</p>
      <ul className="ui-list">
        {talentsOfSkill(skill).map((talent) => (
          <Line
            key={talent.id} mark={talent.tier <= field.awake ? 'check' : talent.tier <= field.open ? 'star' : 'lock'}
            name={talent.name} words={talent.desc} much={talentWords(talent, field)}
          />
        ))}
      </ul>
    </Part>
  );
}

/** what goes into a field's count, where it is more than its stones */
function countWords({ places, jewels, emblems, liesWell, favored }: Laying['reading']['fields'][keyof Laying['reading']['fields']]): string {
  if (!places.length) return '';
  const more = [
    jewels && `${jewels} for ${jewels > 1 ? 'its jewels' : 'its jewel'}`,
    favored && '2 because this shield was made for it',
    liesWell && '2 because it lies well, metal beside color',
    emblems && `${emblems * 4} for ${emblems > 1 ? 'the emblems' : 'the emblem'} beside it`,
  ].filter((it): it is string => !!it);
  return more.length ? `That is ${places.length} ${places.length > 1 ? 'stones' : 'stone'}, and ${listed(more)}.` : '';
}

function Patterns({ shield, reading: { patterns } }: Laying) {
  return (
    <Part title="Patterns that count on it">
      <ul className="ui-list">
        {shield.patterns.map((id) => (
          <Line key={id} mark={patterns.includes(id) ? 'check' : 'shield'} name={PATTERNS[id].name} words={`${PATTERNS[id].how}.`} much={<small>{giftInShort(PATTERN_GIFTS[id])}{patterns.includes(id) && <span className="ui-unseen">, laid</span>}</small>} />
        ))}
      </ul>
    </Part>
  );
}

function Shields({ laying: { shield, wear, make, say } }: { laying: Laying }) {
  const picture = useCallback((id: ShieldId, laid: Laid | null) => <ShieldPicture id={id} laid={laid ?? NONE} />, []);
  return (
    <Things
      title="Your shields" ids={SHIELD_IDS} inUse={shield.id} picture={picture} use={wear} make={make} say={say}
      name={(id) => SHIELDS[id].name} gives={(id) => `${giftWords(SHIELD_GIFTS[id])} ${favorWords(id)}`}
    />
  );
}
const NONE: Laid = {};

const favorWords = (id: ShieldId): string => (SHIELDS[id].favors.length ? `Made for ${listed(SHIELDS[id].favors.map(skillName))}.` : 'The largest of all.');

function ShieldPicture({ id, laid }: { id: ShieldId; laid: Laid }) {
  const paint: Paint = useCallback((g, look, wide, high) => paintShield(g, look, id, laid, shieldFit(id, wide, high)), [id, laid]);
  return <Drawn paint={paint} aria-hidden="true" />;
}
