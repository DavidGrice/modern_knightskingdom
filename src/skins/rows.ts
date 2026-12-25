// The styles of the interface, as a list: what they are called, and the two colours that are there before anything of the
// style itself has been loaded. No imports, so that the page's frame (app/layout.tsx), the settings and the chooser can
// read it alike; what a style looks like is in its own folder beside this file, fetched when it is worn (load.ts).
//
// A new style is a row here, a line in load.ts and a folder.

interface SkinRow {
  id: string;
  name: string;
  /** what it is, in a few words */
  blurb: string;
  /** the ground of the screen until its cover is painted, and the words on it */
  ground: string;
  ink: string;
  /** it can be chosen: every screen of the game wears it */
  open: boolean;
}

export const SKINS = [
  { id: 'glass', name: 'Aero Glass Realm', blurb: 'Sky, grass, water drops and green gel', ground: '#0a67b6', ink: '#ffffff', open: true },
  { id: 'metal', name: 'Metalheart Forge', blurb: 'Blackened steel, coloured where it was heated', ground: '#0d1018', ink: '#e6eaf1', open: true },
  { id: 'chrome', name: 'Millennium Chrome', blurb: 'Liquid chrome and pearl plastic from the year 2000', ground: '#dbe7ed', ink: '#18242c', open: true },
  { id: 'leather', name: 'Guild Leather', blurb: "A master's tool roll with a ledger inside", ground: '#6a3a1b', ink: '#f7e4b9', open: true },
  { id: 'vellum', name: 'Illuminated Vellum', blurb: 'A manuscript page with gilt letters and vines', ground: '#f6ebcd', ink: '#2b1709', open: false },
  { id: 'rose', name: 'Rose Window', blurb: 'Lead and coloured glass, lit from behind', ground: '#14131f', ink: '#fbf2da', open: false },
  { id: 'brick', name: 'Master Builder', blurb: 'The building booklet, with bricks for buttons', ground: '#f6c915', ink: '#16202a', open: false },
  { id: 'almanac', name: 'Celestial Almanac', blurb: "Midnight velvet, engraved gold, a fortune teller's cards", ground: '#120d3c', ink: '#fbf0d2', open: false },
] as const satisfies readonly SkinRow[];

export type SkinId = (typeof SKINS)[number]['id'];

export const DEFAULT_SKIN: SkinId = 'glass';

export const isSkin = (id: unknown): id is SkinId => SKINS.some((skin) => skin.id === id);
