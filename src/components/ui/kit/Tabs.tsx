'use client';
import type { KeyboardEvent } from 'react';
import Icon from '../icons/Icon';
import type { MarkName } from '../icons/marks';
import { cls } from './cls';

export interface Tab<T extends string> {
  id: T;
  name: string;
  mark: MarkName;
}

/** Where a key takes one from tab `at` of `many`: the arrows go round, Home and End to the ends; null for any other key. */
export function tabAfter(key: string, at: number, many: number): number | null {
  switch (key) {
    case 'ArrowRight': return (at + 1) % many;
    case 'ArrowLeft': return (at - 1 + many) % many;
    case 'Home': return 0;
    case 'End': return many - 1;
    default: return null;
  }
}

/** The tabs of a window. With the keyboard one tabs to the chosen one and goes on with the arrows. */
export function Tabs<T extends string>({ label, tabs, on, onPick }: {
  /** what they are the parts of, for screen readers */
  label: string;
  tabs: readonly Tab<T>[];
  on: T;
  onPick: (id: T) => void;
}) {
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const next = tabAfter(e.key, tabs.findIndex((tab) => tab.id === on), tabs.length);
    if (next === null) return;
    e.preventDefault();
    onPick(tabs[next].id);
    (e.currentTarget.children[next] as HTMLElement).focus();
  };
  return (
    <nav className="ui-tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === on}
          tabIndex={tab.id === on ? 0 : -1}
          className={cls('ui-tab', tab.id === on && 'on')}
          onClick={() => onPick(tab.id)}
        >
          <Icon name={tab.mark} />
          <span>{tab.name}</span>
        </button>
      ))}
    </nav>
  );
}
