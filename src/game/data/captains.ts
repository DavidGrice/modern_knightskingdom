// Who leads the outlaw bands: twenty captains for each, one after another, with a name, a face, a dress, a weapon and a way
// to fight of their own. Only the people are here; how one rises and falls is game/captains.ts, what is saved of it types/world.ts's
// BandCaptain, which keeps no more of them than their place in the list. So nobody in it may ever change places: a name
// more goes to the end, and is heard of only once ROUND counts it.
import type { Arms, FightWeapon } from '../combat/fightClips';
import type { Way } from '../combat/ways';
import type { FigureLook } from '../types';

/** what they are called as they rise, from the first rank to the fifth: said before the name (and none of them a rank of
 *  the player's: data/ranks.ts) */
export const TITLES = ['Captain', 'High Captain', 'Chieftain', 'High Chieftain', 'Warlord'] as const;

/** the heads of the original's plain people, each with its hat or helmet: nobody goes bareheaded */
const HEAD = {
  kettle: 'minifigjohnmayne00', kettleToo: 'minifigrichardstrong00', plumed: 'minifiggilbertbad00', helmet: 'minifigweezil00',
  hood: 'minifiggenericbad00', feather: 'minifiggenericgood00', plumes: 'minifigprincessstorm00', pointed: 'minifigqueenleonora00',
};
/** ...the two of them that are a woman's */
const WOMEN: ReadonlySet<keyof typeof HEAD> = new Set(['plumes', 'pointed']);
/** and the bodies, but none with the lion or the bull on it: the bands are no house's men */
const BODY = { jerkin: 'minifiggilbertbad00', mail: 'minifigjohnmayne00', shirt: 'minifigrichardstrong00', doublet: 'minifigprincessstorm00' };

export interface CaptainOfTheirs {
  /** without a title: "Ulf Longtooth" */
  name: string;
  woman: boolean;
  look: FigureLook;
  arms: Arms;
  /** what there is to how they fight, beyond striking */
  way?: Way;
}

type Row = readonly [
  name: string, head: keyof typeof HEAD, body: keyof typeof BODY, arms: number, hips: number, legs: number, weapon: FightWeapon, way?: 'shield' | 'coward',
];

const captain = ([name, head, body, armColor, hipColor, legColor, weapon, way]: Row): CaptainOfTheirs => ({
  name,
  woman: WOMEN.has(head),
  look: { name, headDonor: HEAD[head], bodyDonor: BODY[body], armColor, handColor: 18, hipColor, legColor },
  arms: { weapon, shield: way === 'shield' },
  way: weapon === 'spell' ? 'spell' : way,
});

/** The bands' captains by the band's id (data/hideouts.ts). A band is known by its colors (data/colours.ts names them): the
 *  Reed Wolves by the greens and browns of the river meadows, the Broken Lances by rust, oxblood and steel. */
export const CAPTAINS: Readonly<Record<string, readonly CaptainOfTheirs[]>> = {
  reed_wolves: ([
    ['Ulf Longtooth', 'plumed', 'jerkin', 204, 75, 47, 'axe'],
    ['Edith Adder', 'pointed', 'doublet', 31, 75, 206, 'spell'],
    ['Barnaby Bog', 'kettle', 'shirt', 206, 73, 75, 'halberd', 'coward'],
    ['Wulfric Graymane', 'helmet', 'mail', 45, 75, 46, 'axe', 'shield'],
    ['Agnes Heron', 'plumes', 'mail', 203, 47, 45, 'spear'],
    ['Perkin Leech', 'feather', 'jerkin', 31, 47, 234, 'sword'],
    ['Thurstan Mudboots', 'kettleToo', 'jerkin', 73, 47, 75, 'sword', 'shield'],
    ['Sibyl Fenlight', 'pointed', 'jerkin', 51, 38, 51, 'spell'],
    ['Reynard Reedcutter', 'hood', 'shirt', 202, 73, 205, 'halberd'],
    ['Tib Eelhand', 'kettle', 'jerkin', 51, 38, 47, 'halberd', 'coward'],
    ['Hawise Nightjar', 'plumes', 'jerkin', 75, 38, 206, 'axe'],
    ['Godric Graywater', 'kettleToo', 'mail', 51, 75, 45, 'greatsword'],
    ['Osbert Croak', 'hood', 'jerkin', 30, 73, 31, 'spell'],
    ['Winifred Snare', 'plumes', 'shirt', 205, 75, 73, 'sword', 'shield'],
    ['Leofric Otter', 'feather', 'mail', 234, 75, 31, 'spear'],
    ['Ivo Mire', 'plumed', 'shirt', 47, 38, 204, 'axe'],
    ['Ursula Wolfskin', 'plumes', 'doublet', 73, 47, 75, 'halberd'],
    ['Humphrey Puddle', 'kettle', 'mail', 202, 73, 46, 'halberd', 'coward'],
    ['Aldred Thornback', 'plumed', 'mail', 31, 47, 206, 'axe', 'shield'],
    ['Elspeth Rushlight', 'pointed', 'mail', 73, 47, 31, 'spell'],
  ] satisfies Row[]).map(captain),
  broken_lances: ([
    ['Hugh Rust', 'plumed', 'mail', 55, 38, 47, 'axe', 'shield'],
    ['Griselda Flint', 'plumes', 'jerkin', 43, 38, 37, 'axe'],
    ['Fulk Halfhelm', 'helmet', 'jerkin', 23, 47, 43, 'spear'],
    ['Drogo Blackmail', 'hood', 'mail', 38, 23, 37, 'halberd', 'coward'],
    ['Isolde Cinder', 'pointed', 'jerkin', 23, 38, 55, 'spell'],
    ['Ranulf Crookspear', 'kettle', 'jerkin', 55, 47, 38, 'spear'],
    ['Baldric Dent', 'kettleToo', 'mail', 42, 38, 23, 'sword', 'shield'],
    ['Mabel Hammer', 'plumes', 'shirt', 55, 38, 47, 'axe'],
    ['Eustace Lackpenny', 'feather', 'shirt', 47, 72, 55, 'halberd', 'coward'],
    ['Gervase Splinter', 'plumed', 'jerkin', 23, 38, 38, 'spear'],
    ['Hildegard Stone', 'plumes', 'mail', 43, 47, 43, 'sword', 'shield'],
    ['Walter Wormwood', 'hood', 'shirt', 55, 38, 23, 'spell'],
    ['Warin Scar', 'helmet', 'mail', 23, 38, 37, 'greatsword'],
    ['Cecily Quick', 'plumes', 'doublet', 23, 38, 38, 'sword'],
    ['Bertram Boarshead', 'kettle', 'mail', 55, 47, 23, 'halberd'],
    ['Guy Gallows', 'hood', 'jerkin', 38, 47, 55, 'axe'],
    ['Agatha Sparks', 'pointed', 'mail', 38, 23, 38, 'spell'],
    ['Maynard Potlid', 'kettleToo', 'jerkin', 43, 38, 55, 'axe', 'shield'],
    ['Bertha Thunder', 'plumes', 'doublet', 42, 23, 38, 'greatsword'],
    ['Grimbald Backstep', 'feather', 'jerkin', 55, 38, 43, 'halberd', 'coward'],
  ] satisfies Row[]).map(captain),
};
