import { useId, type ComponentProps, type ReactNode } from 'react';
import Icon from '../icons/Icon';
import { cls } from './cls';

/** A window of the game: its title, its tabs if it has any (`<Tabs>`), the page one reads and scrolls, and a foot for what
 *  is done with the whole. */
export function Sheet({ title, tabs, page, onClose, foot, filled, className, children }: {
  title: ReactNode;
  tabs?: ReactNode;
  /** which of the tabs' pages is open, by its name: each one begins at its top */
  page?: string;
  onClose?: () => void;
  foot?: ReactNode;
  /** by one thing, to its frame: the title is read out only */
  filled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className={cls('ui-sheet', filled && 'filled', className)} aria-labelledby={id}>
      <header className="ui-top">
        <h1 className="ui-title" id={id}>{title}</h1>
        {tabs}
        {onClose && (
          <button type="button" className="ui-close" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        )}
      </header>
      <div key={page} className="ui-page" role={page && 'tabpanel'} aria-label={page}>{children}</div>
      {foot && <footer className="ui-foot">{foot}</footer>}
    </section>
  );
}

/** A part of a page, under its heading. */
export function Part({ title, className, children }: { title: ReactNode; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={cls('ui-part', className)} aria-labelledby={id}>
      <h2 className="ui-head" id={id}>{title}</h2>
      {children}
    </section>
  );
}

/** A small thing that stands by itself: a save, a note. */
export function Card({ title, className, alert, children, ...rest }: {
  title?: ReactNode;
  /** read out at once: something is wrong */
  alert?: boolean;
} & Omit<ComponentProps<'section'>, 'title'>) {
  return (
    <section className={cls('ui-card', className)} role={alert ? 'alert' : undefined} {...rest}>
      {title && <h3>{title}</h3>}
      {children}
    </section>
  );
}
