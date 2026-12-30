'use client';
// What stands beside the board of a page: at its top, always in sight, what has come of the last press, and below it the rest,
// which scrolls.
import type { ReactNode } from 'react';

export default function Side({ said, children }: { said: string; children: ReactNode }) {
  return (
    <div className="game-side ab-side">
      <p className="ab-said" role="status">{said}</p>
      <div className="ab-rest">{children}</div>
    </div>
  );
}
