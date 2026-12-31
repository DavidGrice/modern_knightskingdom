// What one can do with the view from above and with the piece in hand, wherever it is asked for: by a key (components/build/
// useBuildHotkeys.ts) or by a button beside the list of pieces (components/hud/build/). The view itself does it, and is only there
// while one builds.
export interface BuildActs {
  /** turns the piece in hand: by a quarter, or where nothing snaps to the grid a little (`far`: by a quarter there as well) */
  turn: (far?: boolean) => void;
  /** makes it larger (1) or smaller (-1), where nothing snaps to the grid */
  size: (way: 1 | -1, far?: boolean) => void;
  undo: () => void;
  /** goes a quarter round what one looks at, to the right (1) or to the left (-1) */
  look: (way: 1 | -1) => void;
  /** nearer (1), or farther away (-1) */
  near: (way: 1 | -1) => void;
  /** puts down what is in hand where it is shown, for whoever has no button to hold there: a finger. (All of a row, if one is laid.) */
  place: () => void;
  /** whether things snap to the grid, changed over */
  snap: () => void;
}
export const buildActs: { now: BuildActs | null; /** how many pieces `place` would put down, and whether it can */ ready: { many: number; can: boolean } } = { now: null, ready: { many: 0, can: false } };
