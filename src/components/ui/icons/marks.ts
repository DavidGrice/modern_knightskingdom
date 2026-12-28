// The game's own drawn marks: what a button, a tab, a thing one carries is known by. Each lies in a square of 24, in layers,
// so that every style of the interface can make it its own way: cut in steel, inked and gilded, set in lead.
//   fill  the body of the thing, which can hold a colour and gets an outline
//   cut   lines cut into that body
//   line  lines that stand by themselves
//   of    what the thing is made of: a style may give each of these its own colour

export type Substance = 'steel' | 'wood' | 'stone' | 'vert' | 'or' | 'gules' | 'azure'; // (the last four: heraldry's green, gold, red, blue)

export interface Mark {
  of: Substance;
  fill?: string;
  cut?: string;
  line?: string;
}

export const MARKS = {
  // ---------- weapons and tools ----------
  sword: {
    of: 'steel',
    fill: 'M12 1.5l2.2 3.2V14h-4.4V4.7z',
    cut: 'M12 5v8',
    line: 'M6.8 14.6h10.4M12 15v4.6M10.4 21h3.2',
  },
  swords: {
    of: 'steel',
    fill: 'M21.5 1.5l-1 5L9.8 17.2 6.8 14.2 17.5 2.5zM2.5 1.5l1 5L14.2 17.2l3-3L6.5 2.5z',
    line: 'M4.8 13.2l6 6M6.6 17.4L3 21M19.2 13.2l-6 6M17.4 17.4L21 21',
  },
  halberd: { of: 'steel', fill: 'M12 3.4l5.6 1.7c.7 2.7.3 5.2-1.1 7.2L12 10.6zM12 5.6L8 7.3 12 9z', line: 'M12 1v22' },
  spear: { of: 'steel', fill: 'M12 .8l2.7 5L12 10 9.3 5.8z', line: 'M12 10v13M10 11.6h4' },
  axe: {
    of: 'steel',
    fill: 'M12.8 3.6c3.4-1.2 6.3-.8 8.2 1.2-.2 3.9-1.5 6.6-4.3 8.4-.8-2.5-2.2-4.2-4.6-5.2z',
    line: 'M14.2 2L5.6 22',
  },
  crossbow: {
    of: 'wood',
    fill: 'M10.7 6h2.6v14.5a1.3 1.3 0 0 1-2.6 0z',
    line: 'M3 11.5C5 5.5 9 4 12 4s7 1.5 9 7.5M3 11.5l9 1 9-1',
  },
  longbow: {
    of: 'wood',
    fill: 'M17.6 9.6l3.6-3.2-.3 4.2z',
    line: 'M7 1.8c6.6 3.4 8 6.8 8 10.2s-1.4 6.8-8 10.2M7 1.8v20.4M4 13.9L19.5 8',
  },
  shield: {
    of: 'gules',
    fill: 'M4 3.5h16v7.2c0 5.3-3.2 8.9-8 11.3-4.8-2.4-8-6-8-11.3z',
    cut: 'M12 4v17.4M4.3 10.5h15.4',
  },
  helm: {
    of: 'steel',
    fill: 'M5 21V11a7 7 0 0 1 14 0v10h-4.6v-6.2h-4.8V21z',
    cut: 'M12 4.6v10M6.5 11.5h11',
    line: 'M12 4V1.6',
  },
  pick: { of: 'steel', fill: 'M2.6 9.2C8 3.6 15 2.6 21.6 6.6c-5.9-1.2-11.7-.8-17 4z', line: 'M13.4 6.2L9 22' },
  hammer: { of: 'steel', fill: 'M4 4.5h11.5L20 8.3v2.2H4z', cut: 'M7 4.8v5.4', line: 'M10.5 10.5V22' },
  rod: {
    of: 'wood',
    fill: 'M17.3 17.6c1.9-1.7 4-1.7 5.2 0-1.2 1.8-3.3 1.8-5.2 0z',
    line: 'M3 21.5L16 2.5M16 2.5c2.6 2.8 2.6 8.3 1.7 13.3M7.3 17.3l1.7 1',
  },
  boot: { of: 'wood', fill: 'M7 2.5h7.5V12c1.5 2.2 6.5 1.8 6.5 6v3H7z', cut: 'M7 6.2h7.5M7 18.3h14' },

  // ---------- goods ----------
  wood: {
    of: 'wood',
    fill: 'M8.2 8.3l9-4.1a4.3 4.3 0 0 1 3.7 7.7l-9 4.3zM6.5 8a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6z',
    cut: 'M6.5 10.8a1.5 1.5 0 1 0 .1 0M12.5 9.6l4.3-2M13.5 12.5l4.3-2',
    line: 'M6.5 16.6l11.8 1.9 3.4-6.5',
  },
  stone: {
    of: 'stone',
    fill: 'M3 16.5l2.7-7L12 5l6.7 3L21 15l-3.7 4.5H6z',
    cut: 'M5.7 9.5l5.6 2.7 7.4-4.2M11.3 12.2l-1 7.2',
  },
  iron: { of: 'steel', fill: 'M2.5 18l3-6.5h13l3 6.5zM7 11l2-4.5h6L17 11z', cut: 'M5 15h14' },
  gold: { of: 'or', fill: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19z', cut: 'M8 15.5V9l4 3 4-3v6.5zM8 17.3h8' },
  coin: { of: 'or', fill: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', cut: 'M12 7.5v9M9 9.5h4.5a1.8 1.8 0 0 1 0 3.6H10' },
  herb: {
    of: 'vert',
    fill: 'M12 13C6.5 13 4 9.5 4 4c5.5 0 8 3.5 8 9zM12 16c0-4.5 2.6-7.3 8-7.3 0 5.1-2.8 7.8-8 7.3z',
    cut: 'M6.5 6.5L12 13M18 10.7L12 16',
    line: 'M12 10v12',
  },
  wheat: {
    of: 'or',
    fill: 'M12 1.5c1.9 1.7 1.9 3.9 0 5.6-1.9-1.7-1.9-3.9 0-5.6zM12.7 11.5c.1-2.6 1.7-4 4.6-4-.1 2.7-1.8 4.1-4.6 4zM11.3 11.5c-.1-2.6-1.7-4-4.6-4 .1 2.7 1.8 4.1 4.6 4zM12.7 16.5c.1-2.6 1.7-4 4.6-4-.1 2.7-1.8 4.1-4.6 4zM11.3 16.5c-.1-2.6-1.7-4-4.6-4 .1 2.7 1.8 4.1 4.6 4z',
    line: 'M12 7.5v15',
  },
  bread: {
    of: 'or',
    fill: 'M3 13c0-4 4-6.5 9-6.5s9 2.5 9 6.5c0 2-1 3-2.5 3v3h-13v-3C4 16 3 15 3 13z',
    cut: 'M8.5 9.5l1.5 3M12.2 8.7l1.5 3M16 9.5l1 2.5',
  },
  fish: {
    of: 'azure',
    fill: 'M2 12c3.5-5 10-6 14.5-1.7L22 6.8v10.4l-5.5-3.5C12 18 5.5 17 2 12z',
    cut: 'M6.7 11.2v.1M10.5 8.7c1.2 2 1.2 4.6 0 6.6',
  },
  flame: {
    of: 'gules',
    fill: 'M12 1.5c1 4 6.5 6 6.5 12.2A6.5 6.5 0 0 1 12 20.5a6.5 6.5 0 0 1-6.5-6.8c0-3.4 2-4.8 2.8-7.7 1.4.8 2 2 2.2 3.5C12 7.5 12.5 4.5 12 1.5z',
    cut: 'M12 20c-2-1.5-3-3-2.5-5 .8 0 1.8-.8 2.3-2 1.7 1.6 3 3 2.5 5',
  },
  sack: {
    of: 'wood',
    fill: 'M8.5 7C5 10 3.5 13.5 4 17.5c.3 2.3 2 3.5 4.5 3.5h7c2.5 0 4.2-1.2 4.5-3.5.5-4-1-7.5-4.5-10.5zM8 3.5l1.5 2.7h5L16 3.5c-2.6 1.2-5.4 1.2-8 0z',
    line: 'M7.8 7h8.4',
  },

  // ---------- people, places and beasts ----------
  people: {
    of: 'azure',
    fill: 'M9 4.5a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4zM2.8 20c0-4.3 2.5-7 6.2-7s6.2 2.7 6.2 7z',
    line: 'M16.2 5.2a3 3 0 0 1 0 5.6M17.2 13.3c2.6.7 4 3.2 4 6.7',
  },
  hand: {
    of: 'or',
    fill: 'M7 12V5.5a1.5 1.5 0 0 1 3 0V11 3.8a1.5 1.5 0 0 1 3 0V11 5a1.5 1.5 0 0 1 3 0v7.5l.3-3.3a1.5 1.5 0 0 1 3 .2c-.2 7-1.3 12.1-7 12.1-4.2 0-6.2-2.3-8.7-6.8-.9-1.7 1.4-3 2.6-1.6z',
  },
  eye: {
    of: 'azure',
    fill: 'M1.5 12C4.5 7.2 8 4.9 12 4.9S19.5 7.2 22.5 12C19.5 16.8 16 19.1 12 19.1S4.5 16.8 1.5 12z',
    cut: 'M12 8.4a3.6 3.6 0 1 0 .1 0M12 11.3a.7.7 0 1 0 .1 0',
  },
  skull: {
    of: 'stone',
    fill: 'M12 2.5c-5.2 0-8.7 3.4-8.7 8.1 0 2.9 1.3 5 3.5 6.2V21h10.4v-4.2c2.2-1.2 3.5-3.3 3.5-6.2 0-4.7-3.5-8.1-8.7-8.1z',
    cut: 'M8.5 9.3a1.7 1.7 0 1 0 .1 0M15.4 9.3a1.7 1.7 0 1 0 .1 0M12 13.6v1.6M10.2 18v3M13.8 18v3',
  },
  horse: {
    of: 'wood',
    fill: 'M7 21.5c0-5 1-7 3-9-1.5.8-3.4 1.9-5.4 1.9L3 12c2-2.7 3.3-6.7 7.3-8.7L11 1.5l2 1.8c4.5 1 7 5 7 10.2v8z',
    cut: 'M9.7 7.2v.1M13 4c2.5 2.5 4 5.5 4 10.5',
  },
  keep: { of: 'stone', fill: 'M4 21V5h3v2.5h3V5h4v2.5h3V5h3v16h-5.5v-5a2.5 2.5 0 0 0-5 0v5z', cut: 'M4.5 11h15' },
  gate: {
    of: 'stone',
    fill: 'M3 21.5V10a9 9 0 0 1 18 0v11.5h-4.5V10.5a4.5 4.5 0 0 0-9 0v11z',
    cut: 'M4 8h4M16 8h4M3 14.5h4.5M16.5 14.5H21',
    line: 'M12 21.5v-8M9.3 16l2.7-2.7 2.7 2.7',
  },
  bench: { of: 'wood', fill: 'M2 9h20v3.5h-3V21h-3.2v-8.5H8.2V21H5v-8.5H2z', line: 'M8.2 17h7.6M8.5 9V4.8M6 4.8h5' },
  crown: { of: 'or', fill: 'M3.5 19L2 8l5.3 3.7L12 4l4.7 7.7L22 8l-1.5 11z', cut: 'M4 15.7h16', line: 'M12 2v.1' },

  // ---------- what is written and what is counted ----------
  book: {
    of: 'gules',
    fill: 'M4 4.5C7 3 10 3.5 12 5.2 14 3.5 17 3 20 4.5v14.7c-3-1.2-6-.8-8 1-2-1.8-5-2.2-8-1z',
    cut: 'M12 5.2v15M6.5 8.3c1.4-.4 2.5-.2 3.3.3M14.2 8.6c.8-.5 1.9-.7 3.3-.3',
  },
  scroll: {
    of: 'or',
    fill: 'M6 3.5h12.5a2 2 0 0 1 0 4H17v11a2.5 2.5 0 0 1-2.5 2.5H4.5a2.3 2.3 0 0 0 1.8-2.5z',
    cut: 'M9 8.5h5M9 11.8h5M9 15h3.5',
  },
  quill: {
    of: 'azure',
    fill: 'M21 2.5C13.5 3.3 8 7.5 6.5 15l2.7 2.7C16.7 16.2 20.5 10.5 21 2.5z',
    cut: 'M16.8 6.8L7.8 16.3M13 10.5l-.3 4M10 13.5l-3-1.5',
    line: 'M3 21.5L7.8 16.3',
  },
  star: { of: 'or', fill: 'M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8L2.2 9.1l6.9-.8z' },
  sun: {
    of: 'or',
    fill: 'M12 7.3a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 0 1 0-9.4z',
    line: 'M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M19.4 4.6l-2.1 2.1M6.7 17.3l-2.1 2.1',
  },
  moon: { of: 'or', fill: 'M14.5 2.5A9.7 9.7 0 1 0 21 16.2 8.2 8.2 0 0 1 14.5 2.5z' },
  hours: {
    of: 'or',
    fill: 'M6 3h12c0 4.7-2.5 6.7-4.2 9 1.7 2.3 4.2 4.3 4.2 9H6c0-4.7 2.5-6.7 4.2-9C8.5 9.7 6 7.7 6 3z',
    cut: 'M8.3 7.3h7.4M8.5 21c.8-2.3 2.2-3.4 3.5-4.6 1.3 1.2 2.7 2.3 3.5 4.6',
    line: 'M4.5 3h15M4.5 21h15',
  },

  // ---------- the workings of the game ----------
  cog: {
    of: 'steel',
    fill: 'M10.4 4L10.6 1.3L13.4 1.3L13.6 4L16.5 5.2L18.6 3.4L20.6 5.4L18.8 7.5L20 10.4L22.7 10.6L22.7 13.4L20 13.6L18.8 16.5L20.6 18.6L18.6 20.6L16.5 18.8L13.6 20L13.4 22.7L10.6 22.7L10.4 20L7.5 18.8L5.4 20.6L3.4 18.6L5.2 16.5L4 13.6L1.3 13.4L1.3 10.6L4 10.4L5.2 7.5L3.4 5.4L5.4 3.4L7.5 5.2z M12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z',
  },
  palette: {
    of: 'gules',
    fill: 'M12 3C6.3 3 2.3 6.8 2.3 11.7c0 5.3 4.6 9.3 9.6 9.3 1.7 0 2.2-1.1 1.8-2.4-.6-1.9.5-3.1 2.5-3.1h2.3c2.1 0 3.2-1.4 3.2-3.4C21.7 6.9 17.5 3 12 3z',
    cut: 'M6.9 11.3a1.1 1.1 0 1 0 .1 0M9.7 6.7a1.1 1.1 0 1 0 .1 0M15 6.7a1.1 1.1 0 1 0 .1 0',
  },
  horn: {
    of: 'or',
    fill: 'M3.5 4.2C3 13.5 9 20.8 18.3 21.5l2.5-8.2C14.3 12.9 8.3 9.3 6.6 2.8z',
    cut: 'M4.4 9.3l4-1.8M12.8 19.9l2.2-7.7',
    line: 'M2.8 4.8l4.6-2.6M22.6 9.3c-.7-1.8-1.9-3-3.6-3.7M18.8 10c-.4-1-1.1-1.7-2-2.1',
  },
  pad: {
    of: 'steel',
    fill: 'M7.3 6.5h9.4c3.2 0 5.1 3 5.6 7 .4 3.2-.7 5-2.4 5-1.9 0-2.7-1.9-4.2-3.3H8.3C6.8 16.6 6 18.5 4.1 18.5c-1.7 0-2.8-1.8-2.4-5 .5-4 2.4-7 5.6-7z',
    cut: 'M7.5 9v4M5.5 11h4M15.3 9.7v.1M18 12.3v.1',
  },
  key: {
    of: 'or',
    fill: 'M7 7a5 5 0 1 0 4.7 6.7H14v2.6h2.7v-2.6h1.6v3.6h3V10.3h-9.6A5 5 0 0 0 7 7z',
    cut: 'M7 10.6a1.4 1.4 0 1 0 .1 0',
  },
  lock: { of: 'stone', fill: 'M5 10.5h14V21H5z', cut: 'M12 14v3.5', line: 'M8 10.5V7.3a4 4 0 0 1 8 0v3.2' },
  warn: { of: 'or', fill: 'M12 2.5L22.5 21h-21z', cut: 'M12 9v6M12 17.9v.1' },
  arrow: { of: 'stone', line: 'M4 12h15.5M13.5 6l6 6-6 6' },
  back: { of: 'stone', line: 'M20 12H4.5M10.5 6l-6 6 6 6' },
  turn: { of: 'stone', line: 'M19.5 12a7.5 7.5 0 1 1-2.5-5.6M17.8 2.4v4.4h-4.4' },
  plus: { of: 'stone', line: 'M12 5v14M5 12h14' },
  check: { of: 'vert', line: 'M4.5 12.5l5 5.5L19.5 6' },
  close: { of: 'stone', line: 'M6 6l12 12M18 6L6 18' },
} satisfies Record<string, Mark>;

export type MarkName = keyof typeof MARKS;
