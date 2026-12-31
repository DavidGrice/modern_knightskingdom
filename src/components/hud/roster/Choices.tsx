'use client';
// One of a few that somebody has, does or stands at: what each is in words, and what there is of it.
import type { ReactNode } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { Tile } from '@/components/ui/kit';
import type { MarkName } from '@/lib/marks';

export interface Choice { id: string; name: string; words?: ReactNode; mark?: MarkName; on: boolean; /** there is none of it to be had */ not?: boolean; pick: () => void }

export default function Choices({ title, all, children }: { title: string; all: readonly Choice[]; children?: ReactNode }) {
  return (
    <section className="ro-choose" aria-label={title}>
      <h3>{title}</h3>
      {children}
      <div className="ui-tiles">
        {all.map(({ id, name, words, mark, on, not, pick }) => (
          <Tile key={id} on={on} disabled={not && !on} onClick={() => { if (!on) pick(); }}>
            {mark && <Icon name={not && !on ? 'lock' : mark} size="1.5rem" />}<b>{name}</b>{words && <small>{words}</small>}
          </Tile>
        ))}
      </div>
    </section>
  );
}

/** what is said of a thing that comes out of the Armory */
export const stockWords = (stock: number, on: boolean): string => (on ? 'In use' : stock > 0 ? `${stock} in the Armory` : 'None in the Armory');
