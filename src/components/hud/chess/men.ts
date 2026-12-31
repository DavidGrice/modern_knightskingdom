// The six kinds of chessmen as they are drawn on the flat board, in a square of 24 like the game's marks (lib/marks.ts): the body
// of each, and the lines cut into it.
import type { Kind } from '@/game/chess/position';

const FOOT = 'M5 22v-2.2l1.6-1.8h10.8l1.6 1.8V22z';

export const MEN: Readonly<Record<Kind, { body: string; cut?: string }>> = {
  pawn: { body: `M12 4.5a3.5 3.5 0 0 1 2.3 6.1c1.7 1.5 2.4 4 2.7 7.4H7c.3-3.4 1-5.9 2.7-7.4A3.5 3.5 0 0 1 12 4.5z${FOOT}` },
  rook: { body: `M5.2 3.2h3.1v2.1h2.3V3.2h2.8v2.1h2.3V3.2h3.1v5.1l-2.2 1.9v5.6l1.4 2.2H6l1.4-2.2v-5.6L5.2 8.3z${FOOT}`, cut: 'M7.6 10.2h8.8M7.6 15.8h8.8' },
  knight: { body: `M7.2 18c0-3.4 1.3-5 3-6.6-1.4.6-3 1.5-4.8 1.5L3.6 10.6c1.8-2.3 2.9-5.7 6.4-7.4l.7-1.9 1.9 1.7c4.3.9 6.4 4.4 6.4 9.2V18z${FOOT}`, cut: 'M9.2 7v.1M13.2 4.6c2.2 1.9 3.3 4.6 3.3 8.4' },
  bishop: { body: `M12 1.8c3.6 3 5.2 5.8 5.2 8.4 0 1.9-.9 3.3-2.3 4.2l1.5 3.6H7.6l1.5-3.6c-1.4-.9-2.3-2.3-2.3-4.2 0-2.6 1.6-5.4 5.2-8.4z${FOOT}`, cut: 'M12 6.4v5.4M9.8 8.7h4.4M9 14.4h6' },
  queen: { body: `M2.8 6.4L7 11l1.5-7L12 9.6 15.5 4 17 11l4.2-4.6L18.8 18H5.2z${FOOT}`, cut: 'M6 14.6h12' },
  king: { body: `M10.8 1.2h2.4v1.9h1.9v2.3h-1.9v2c1-.9 2.2-1.3 3.4-1.3 2.4 0 4.2 1.7 4.2 4.2 0 2.7-1.5 4.8-3.2 7.7H6.4c-1.7-2.9-3.2-5-3.2-7.7 0-2.5 1.8-4.2 4.2-4.2 1.2 0 2.4.4 3.4 1.3v-2H8.9V3.1h1.9z${FOOT}`, cut: 'M12 8.5v6.4M6.3 14.9h11.4' },
};
