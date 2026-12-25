import type { CSSProperties } from 'react';

/** The bricks of a small tower in the order they are laid: left edge and breadth in units, from the bottom row up. */
const ROWS = [
  [[8, 24], [32, 24]],
  [[8, 12], [20, 24], [44, 12]],
  [[8, 24], [32, 24]],
  [[8, 12], [20, 24], [44, 12]],
  [[8, 12], [26, 12], [44, 12]],
];
const BRICKS = ROWS.flatMap((row, up) => row.map(([x, wide]) => ({ x, y: 50 - up * 10, wide })));

/** What stands on the screen while the game, or the style it wears, is still on its way: a tower that builds itself. In the
 *  style's two colours, which are there before anything else (skins/early.ts), and in a typeface that every machine has.
 *  `since`: how long another one has stood there already (ms), to go on where that one is. */
export default function Plaque({ since = 0, children }: { since?: number; children: string }) {
  return (
    <div className="plaque" role="status" style={{ '--since': `${since}ms` } as CSSProperties}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        {BRICKS.map(({ x, y, wide }, i) => (
          <rect key={i} x={x + .75} y={y + .75} width={wide - 1.5} height={8.5} rx={1} style={{ '--i': i } as CSSProperties} />
        ))}
      </svg>
      <p>{children}</p>
    </div>
  );
}
