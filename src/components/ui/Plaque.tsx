import type { CSSProperties, ReactNode } from 'react';

/** The bricks of a small tower in the order they are laid: left edge and breadth in units, from the bottom row up. */
const ROWS = [
  [[8, 24], [32, 24]],
  [[8, 12], [20, 24], [44, 12]],
  [[8, 24], [32, 24]],
  [[8, 12], [20, 24], [44, 12]],
  [[8, 12], [26, 12], [44, 12]],
];
const BRICKS = ROWS.flatMap((row, up) => row.map(([x, wide]) => ({ x, y: 50 - up * 10, wide })));

/** The same bricks once it has come down: how far each has turned, too. */
const FALLEN = [
  ...BRICKS.slice(0, 4), { x: 18, y: 28.5, wide: 24, turn: -14 }, { x: 61, y: 50, wide: 12 }, { x: 58, y: 39, wide: 24, turn: 24 },
  { x: -7, y: 50, wide: 12 }, { x: -20, y: 45.5, wide: 24, turn: -65 }, { x: 77, y: 50, wide: 12 }, { x: -34, y: 50, wide: 12 },
];

const Tower = ({ bricks, viewBox }: { bricks: { x: number; y: number; wide: number; turn?: number }[]; viewBox: string }) => (
  <svg viewBox={viewBox} aria-hidden="true">
    {bricks.map(({ x, y, wide, turn }, i) => (
      <rect
        key={i} x={x + .75} y={y + .75} width={wide - 1.5} height={8.5} rx={1}
        transform={turn ? `rotate(${turn} ${x + wide / 2} ${y + 5})` : undefined} style={{ '--i': i } as CSSProperties}
      />
    ))}
  </svg>
);

/** What stands on the screen while the game, or the style it wears, is still on its way: a tower that builds itself. In the
 *  style's two colours, which are there before anything else (skins/early.ts), and in a typeface that every machine has.
 *  `since`: how long another one has stood there already (ms), to go on where that one is. */
export default function Plaque({ since = 0, children }: { since?: number; children: string }) {
  return (
    <div className="plaque" role="status" style={{ '--since': `${since}ms` } as CSSProperties}>
      <Tower viewBox="0 0 64 64" bricks={BRICKS} />
      <p>{children}</p>
    </div>
  );
}

/** The tower come down, and what is to be said and done about it: for when nothing else can be counted on any longer. */
export function Fallen({ children }: { children: ReactNode }) {
  return (
    <main className="plaque fallen" role="alert">
      <Tower viewBox="-36 0 136 64" bricks={FALLEN} />
      {children}
    </main>
  );
}
