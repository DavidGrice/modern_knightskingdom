'use client';
// What one reads over the world while one plays (readings.css): somebody and how they are, what is at hand, what there is to
// do, what has happened. Parts of a single element have no component: `.ui-plate`, `.ui-goods`, `.ui-belt`, `.ui-chip`,
// `.ui-tag`, `.ui-said`, `.ui-over`, `.ui-hurt`.
import { useRef, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import type { MarkName } from '@/lib/marks';
import { useSkin } from '@/skins/Dressed';
import Icon from '../icons/Icon';
import { cls } from './cls';
import { Bar } from './controls';

/** Somebody: their picture, what they are called, what they are if there is room for that, and how they are (`<Bar>`s). */
export function Person({ picture, name, what, children, ...rest }: { picture: ReactNode; name: string; what?: ReactNode } & ComponentProps<'section'>) {
  return (
    <section className="ui-plate ui-person" {...rest}>
      <div className="ui-portrait"><div className="picture">{picture}</div></div>
      <div className="about">
        <p className="who"><b>{name}</b>{what && <> <span>{what}</span></>}</p>
        <div className="bars">{children}</div>
      </div>
    </section>
  );
}

/** One thing that is at hand, in a place of its own on the belt (`.ui-belt`). A finger can press it if there is something to
 *  be done with that; otherwise it says with which key it is taken. */
export function Slot({ mark, name, many, cap, small, on, atOnce, onPress }: {
  mark: MarkName;
  name: string;
  /** how many there are of it, or of what it needs */
  many?: number;
  cap?: string;
  small?: boolean;
  /** in use just now */
  on?: boolean;
  /** done as the finger comes down, and not as it is lifted: for the middle of a fight, when the other thumb is on the stick.
   *  (Of two fingers at once a browser makes no click.) */
  atOnce?: boolean;
  onPress?: () => void;
}) {
  const fingered = useRef(false);
  const className = cls('ui-slot', small && 'small', on && 'on');
  // (of what is pressed the browser says itself whether it is on)
  const called = [name, many, ...(onPress ? [] : [cap && `key ${cap}`, on && 'in hand'])].filter((word) => word || word === 0).join(', ');
  const inside = <><Icon name={mark} />{many !== undefined && <b className="n">{many}</b>}{cap && <kbd className="ui-key">{cap}</kbd>}</>;
  return onPress
    ? (
      <button
        type="button" className={className} aria-label={called} aria-pressed={!!on}
        onPointerDown={({ pointerType }) => { if ((fingered.current = !!atOnce && pointerType === 'touch')) onPress(); }}
        // (the click that comes of such a touch is no second one; one that comes of a key has no `detail`)
        onClick={({ detail }) => { if (!fingered.current || !detail) onPress(); fingered.current = false; }}
      >
        {inside}
      </button>
    )
    : <div role="img" className={className} aria-label={called}>{inside}</div>;
}

/** Something under a thumb, which does what it does for as long as it is held: `mark`, what that is just now, and the word it is
 *  called by wherever the game speaks of it. Who draws it hears the fingers (hud/TouchControls.tsx): `does` tells them which it is. */
export function Knob({ does, mark, word, what, small }: { does: string; mark: MarkName; word: string; what?: string; small?: boolean }) {
  return (
    <button type="button" tabIndex={-1} className={cls('ui-slot ui-knob', small && 'small')} data-does={does} aria-label={what ? `${word}: ${what}` : word}>
      <Icon name={mark} /><b className="word">{word}</b>
    </button>
  );
}

/** A key that has to be held, with a ring round it that closes meanwhile (0 to 1). */
export function Hold({ share, children }: { share: number; children: ReactNode }) {
  return (
    <span className="ui-hold" style={{ '--hold': share } as CSSProperties}>
      <svg aria-hidden="true"><rect className="run" /><rect className="full" pathLength={1} /></svg>
      <kbd className="ui-key">{children}</kbd>
    </span>
  );
}

/** What there is to do, step by step: how far each has got, and a tick at what is done. */
export function Steps({ steps }: { steps: readonly { id: string; words: ReactNode; have: number; need: number }[] }) {
  return (
    <ul className="ui-steps">
      {steps.map(({ id, words, have, need }) => (have >= need
        ? <li key={id} className="done"><span>{words}</span><Icon name="check" /><span className="ui-unseen">, done</span></li>
        : <li key={id}><span>{words}</span> <b>{have}/{need}</b></li>))}
    </ul>
  );
}

/** What has just happened. */
export function Notice({ mark, gold, children }: { mark?: MarkName; gold?: boolean; children: ReactNode }) {
  return <div className={cls('ui-notice', gold && 'gold')}>{mark && <Icon name={mark} />}<span>{children}</span></div>;
}

/** What is cried out to everybody: what it is, words about it, and how far it has got (0 to 1). */
export function Banner({ title, share, children, ...rest }: { title: string; share?: number } & Omit<ComponentProps<'div'>, 'title'>) {
  return (
    <div className="ui-banner" {...rest}>
      <b>{title}</b>
      {children && <span>{children}</span>}
      {share !== undefined && <Bar of="renown" value={share} thin />}
    </div>
  );
}

const CORNERS = 'M-21-13v-8h8M13-21h8v8M21 13v8h-8M-13 21h-8v-8', ROUND = 'M0-18a18 18 0 0 1 0 36a18 18 0 0 1 0-36';

/** Where one looks: four corners stand round a foe, and a circle closes as a bow is drawn (0 to 1). */
export function Reticle({ foe, drawn }: { foe?: boolean; drawn?: number }) {
  const { ring, dot } = useSkin().reticle;
  return (
    <svg className="ui-reticle" viewBox="-24 -24 48 48" aria-hidden="true">
      <path className="under" d={foe ? ring + CORNERS : ring} />
      <path className="ring" d={ring} />
      <path className="dot" d={dot} />
      {foe && <path className="foe" d={CORNERS} />}
      {drawn !== undefined && <><path className="run" d={ROUND} /><path className="full" d={ROUND} pathLength={1} style={{ '--drawn': drawn } as CSSProperties} /></>}
    </svg>
  );
}
