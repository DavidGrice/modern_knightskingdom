'use client';
// What one sets: words, one of a few, how much of something, on or off. Each is the browser's own control underneath, so
// that keyboard and screen reader know it, with what the style draws in front of it.
import { createContext, useContext, useId, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import type { MarkName } from '@/lib/marks';
import { clamp01 } from '@/lib/math';
import Icon from '../icons/Icon';
import { cls } from './cls';

/** the words a control stands beside, by the id of their element */
const LabelledBy = createContext<string | undefined>(undefined);

/** One line of a page of settings: what it is called, what it does, and the control (`Seg`, `Slider`, `Switch`, `KeyCap`, a
 *  button). */
export function Setting({ name, hint, children }: { name: ReactNode; hint?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <div className="ui-set">
      <div>
        <b id={id}>{name}</b>
        {hint && <small>{hint}</small>}
      </div>
      <LabelledBy value={id}>{children}</LabelledBy>
    </div>
  );
}

/** One line of a list of what there is: what it is, words about it, how much there is, and how far that is on the way to
 *  something (0 to 1). They stand in a `<ul className="ui-list">`. */
export function Line({ mark, name, words, much, share }: { mark?: MarkName; name: ReactNode; words?: ReactNode; much?: ReactNode; share?: number }) {
  return (
    <li className="ui-set">
      {mark && <Icon name={mark} size="1.75rem" />}
      <div>
        <b>{name}</b>
        {words && <small>{words}</small>}
        {share !== undefined && <Bar of="renown" value={share} thin />}
      </div>
      {much !== undefined && <span className="ui-much">{much}</span>}
    </li>
  );
}

/** A line to write in, under its label. */
export function Field({ label, className, ...input }: { label: string } & ComponentProps<'input'>) {
  return (
    <label className={cls('ui-field', className)}>
      <span>{label}</span>
      <input {...input} />
    </label>
  );
}

/** One of a few, all of them in view, each with the colour it has if it has one. */
export function Seg<T extends string | number>({ options, value, onPick, label }: {
  options: readonly { id: T; name: string; colour?: string }[];
  value: T;
  onPick: (id: T) => void;
  label?: string;
}) {
  const group = useId();
  const labelledBy = useContext(LabelledBy);
  return (
    <div className="ui-seg" role="radiogroup" aria-label={label} aria-labelledby={label ? undefined : labelledBy}>
      {options.map(({ id, name, colour }) => (
        <label key={id} className={cls(id === value && 'on')}>
          <input type="radio" className="ui-unseen" name={group} checked={id === value} onChange={() => onPick(id)} />
          {colour && <i className="ui-swatch" style={{ '--c': colour } as CSSProperties} />}
          {name}
        </label>
      ))}
    </div>
  );
}

/** How much of something, with the number in words beside it. */
export function Slider({ value, min, max, step, onChange, say, label }: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  say: (value: number) => string;
  label?: string;
}) {
  const labelledBy = useContext(LabelledBy);
  return (
    <div className="ui-slider" style={{ '--v': (value - min) / (max - min) } as CSSProperties}>
      <div className="run">
        <div className="track" />
        <div className="fill" />
        <div className="knob" />
        <input
          type="range"
          {...{ value, min, max, step }}
          aria-label={label}
          aria-labelledby={label ? undefined : labelledBy}
          aria-valuetext={say(value)}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </div>
      <output>{say(value)}</output>
    </div>
  );
}

/** On or off. */
export function Switch({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label?: string }) {
  const labelledBy = useContext(LabelledBy);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-labelledby={label ? undefined : labelledBy}
      className={cls('ui-switch', on && 'on')}
      onClick={() => onChange(!on)}
    >
      <i />
    </button>
  );
}

/** The key a thing is done with, to be changed: pressed, it is `on` and says that it waits for the next one. */
export function KeyCap({ on, onPress, children }: { on: boolean; onPress: () => void; children: string }) {
  const id = useId();
  const labelledBy = useContext(LabelledBy);
  return (
    <button type="button" id={id} aria-labelledby={labelledBy && `${labelledBy} ${id}`} className={cls('ui-key', on && 'on')} onClick={onPress}>
      {children}
    </button>
  );
}

/** One of a few to choose from, with a picture or a mark on it. They stand in an element of the class `ui-tiles`. */
export function Tile({ on, className, ...rest }: { on: boolean } & ComponentProps<'button'>) {
  return <button type="button" aria-pressed={on} className={cls('ui-tile', on && 'on', className)} {...rest} />;
}

/** One of a few colours. They stand in an element of the class `ui-swatches`. */
export function Swatch({ colour, name, on, onPick }: { colour: string; name: string; on: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      aria-label={name}
      aria-pressed={on}
      className={cls('ui-swatch', on && 'on')}
      style={{ '--c': colour } as CSSProperties}
      onClick={onPick}
    />
  );
}

/** How much there is of something, 0 to 1, with words over it if there are any. One that says more than the words round it
 *  has a `label` for whoever cannot see it. */
export function Bar({ value, of, thin, label, children }: {
  value: number;
  /** what it is a bar of: a style paints each of these its own way */
  of: 'vigour' | 'stamina' | 'renown';
  thin?: boolean;
  label?: string;
  children?: ReactNode;
}) {
  const share = clamp01(value);
  const meter = label ? { role: 'meter', 'aria-label': label, 'aria-valuenow': Math.round(share * 100) } : undefined;
  return (
    <div className={cls('ui-bar', of, thin && 'thin')} style={{ '--v': share } as CSSProperties} {...meter}>
      <i />
      {children && <b>{children}</b>}
    </div>
  );
}
