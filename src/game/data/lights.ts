// How everything in the game shines: its color, how bright it is, how far its light goes (lib/shining.ts says in what measures).
// Whatever is to light its surroundings has a row here, and a `Shine` where it burns (components/world/Shine.tsx).
import type { Stone } from '@/game/crafting/jewels';
import type { FlashKind } from '@/game/flashes';
import type { SkillId } from '@/game/types';
import { ELEMENT_COLOURS, type Element } from '@/lib/rig/tempers';
import type { Light } from '@/lib/shining';

/** the color of a fire */
const FIRE = '#ff9a3c', FIERCE = '#ff7a2a';

export const LIGHTS = {
  torch: { colour: FIRE, bright: 14, reach: 12, wavers: 1, halo: 1 },
  /** the torches where the master of the Crypt waits: fiercer, and redder */
  dreadTorch: { colour: '#ff6a2a', bright: 20, reach: 14, wavers: 1, halo: 1.3 },
  /** a torch in somebody's hand: there may be several on the move at once, so none throws shadows */
  firebrand: { colour: FIRE, bright: 11, reach: 10, wavers: 1, shadows: false, halo: 0.8 },
  campfire: { colour: FIRE, bright: 34, reach: 18, wavers: 1, halo: 1.9 },
  /** a fireplace in a room */
  hearth: { colour: FIRE, bright: 20, reach: 12, wavers: 1, halo: 1.4 },
  forge: { colour: FIERCE, bright: 16, reach: 10, wavers: 0.7, halo: 1.1 },
  /** a tent or a heap of stores that burns, a house in a dragon's fire: that is in the middle of it, and its walls are to hide
   *  nothing of it */
  blaze: { colour: FIERCE, bright: 80, reach: 28, wavers: 1, shadows: false, halo: 5 },
  /** a dragon's breath: at its mouth, which has its own throat and wings stand out against the night, and in the thick of the fire
   *  on its way down, which lights the ground */
  dragonMouth: { colour: '#ff8a30', bright: 50, reach: 16, wavers: 1, shadows: false, halo: 2.2 },
  dragonBreath: { colour: '#ff8a30', bright: 130, reach: 32, wavers: 1, shadows: false, halo: 4.5 },
  /** somebody whom a weapon has set alight */
  burning: { colour: FIRE, bright: 9, reach: 8, wavers: 1, shadows: false, halo: 1.2 },
  /** a pool of lava, which swells more than it wavers */
  lava: { colour: '#ff5a1f', bright: 60, reach: 18, wavers: 0.3, shadows: false },
  /** what falls out of a window, with somebody in behind it */
  window: { colour: '#ffb347', bright: 4, reach: 6, wavers: 0.15, shadows: false, halo: 0.7 },
  /** a caster's magic: in his hand, and on its way */
  spellInHand: { colour: '#a855f7', bright: 4, reach: 5, shadows: false, halo: 0.5 },
  spell: { colour: '#a855f7', bright: 10, reach: 9, shadows: false, halo: 0.8 },
  /** what is found at the end of a crypt */
  relic: { colour: '#e8c141', bright: 3, reach: 6, shadows: false, halo: 0.8 },
  /** a light that goes about on the Barrow Moor, with nobody carrying it */
  wisp: { colour: '#8fd6ff', bright: 6, reach: 8, shadows: false },
  /** before a picture in the great hall, and before the shield there */
  picture: { colour: '#ffe9c4', bright: 13, reach: 8, shadows: false },
  /** over the workshop's table */
  workbench: { colour: '#ffe6b0', bright: 7, reach: 6, shadows: false },
} as const satisfies Record<string, Light>;

/** by their jewel: in its color, but no wall is to be lost in it */
const ofStones = (how: Omit<Light, 'colour'>) => Object.fromEntries(Object.entries({ ruby: '#ff8a80', sapphire: '#7fa8ff', emerald: '#7fe8a4', diamond: '#d8eaff' })
  .map(([stone, colour]): [string, Light] => [stone, { ...how, colour }])) as Readonly<Record<Stone, Light>>;
/** crystals in the rock */
export const CRYSTAL_LIGHTS = ofStones({ bright: 14, reach: 14, shadows: false });
/** a jewel that has come loose from them, whenever it flashes up */
export const GLINTS = ofStones({ bright: 6, reach: 4, shadows: false });

/** The great hall has a window for every skill, and gems in its floor: each shines in the colour of its skill. (Coal is black, so
 *  a smith's window shows its glow.) */
export const SKILL_GLOWS: Readonly<Record<SkillId, string>> = {
  woodcutting: '#35b257', building: '#cfe2ff', combat: '#ee3a30', farming: '#ffd047', mining: '#a45fe6', smithing: '#ff8b2e', fishing: '#3a8ff0',
};
const ofSkills = (how: Omit<Light, 'colour'>) => Object.fromEntries(Object.entries(SKILL_GLOWS)
  .map(([skill, colour]): [string, Light] => [skill, { ...how, colour }])) as Readonly<Record<SkillId, Light>>;
/** what falls in through a whole window */
export const PANE_LIGHTS = ofSkills({ bright: 16, reach: 11, shadows: false });
/** all four gems of a skill */
export const GEM_LIGHTS = ofSkills({ bright: 3, reach: 5, shadows: false });

/** a blade with an element in it: it lights whoever carries it, and what they come close to */
const BLADE = { bright: 7, reach: 6, halo: 0.7, shadows: false } as const;
export const BLADE_LIGHTS: Readonly<Record<Element, Light>> = {
  flame: { ...BLADE, colour: ELEMENT_COLOURS.flame, wavers: 0.6 },
  frost: { ...BLADE, colour: ELEMENT_COLOURS.frost, bright: 5 },
  lightning: { ...BLADE, colour: ELEMENT_COLOURS.lightning, bright: 9 },
  venom: { ...BLADE, colour: ELEMENT_COLOURS.venom },
  light: { ...BLADE, colour: ELEMENT_COLOURS.light, bright: 11, reach: 8 },
  dark: { colour: '#000', bright: 0.01, reach: 3.2, dark: 0.85, shadows: false },
};

/** The same in the head of a bolt or an arrow. There may be some of them in the air at once, and each goes over a lot of land: so it
 *  lights less of it than a blade does. */
const SHOT = { bright: 6, reach: 4.5, halo: 0.5, shadows: false } as const;
export const SHOT_LIGHTS: Readonly<Record<Element, Light>> = {
  flame: { ...SHOT, colour: ELEMENT_COLOURS.flame, wavers: 0.6 },
  frost: { ...SHOT, colour: ELEMENT_COLOURS.frost, bright: 4.5 },
  lightning: { ...SHOT, colour: ELEMENT_COLOURS.lightning, bright: 8 },
  venom: { ...SHOT, colour: ELEMENT_COLOURS.venom },
  light: { ...SHOT, colour: ELEMENT_COLOURS.light, bright: 10, reach: 6 },
  dark: { colour: '#000', bright: 0.01, reach: 2.4, dark: 0.85, shadows: false },
};

/** what flashes up for a moment (game/flashes.ts): powder in a cannon's mouth, in a shot that bursts and in a charge, and a spell. (The
 *  air does not glow round a spell, which may break right before the player's eyes.) */
export const FLASH_LIGHTS: Readonly<Record<FlashKind, Light>> = {
  muzzle: { colour: '#ffc070', bright: 60, reach: 14, halo: 1.8, shadows: false, sudden: true },
  burst: { colour: '#ffb060', bright: 80, reach: 16, halo: 3, shadows: false, sudden: true },
  charge: { colour: '#ffb25a', bright: 220, reach: 30, halo: 6, shadows: false, sudden: true },
  spell: { colour: LIGHTS.spell.colour, bright: 26, reach: 9, shadows: false, sudden: true },
};

/** whoever lightning leaps on to, for as long as that takes */
export const LEAP_LIGHT: Light = { colour: ELEMENT_COLOURS.lightning, bright: 22, reach: 9, halo: 1, shadows: false, sudden: true };

/** A flame that is part of one of the original's models, by how tall it is (metres): 0.42 is our own torch's, those on a castle are
 *  three times as tall, and those on the toys of the workshop's table a tenth. */
export function ofFlame(tall: number): Light {
  const more = (tall / 0.42) ** 0.8, { bright, reach, halo } = LIGHTS.torch;
  return { ...LIGHTS.torch, bright: bright * more, reach: reach * Math.sqrt(more), halo: halo * more ** 0.75 };
}
