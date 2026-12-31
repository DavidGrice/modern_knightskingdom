// What a weapon is worth where one fights with it: how much harm it does a second in each of the fights there are, and how
// much it spares whoever has it. This is what the metals, grips and jewels are weighed against one another by (worth.test.ts).
// None of it is what happens in a fight; it is a yardstick, and the same for every weapon.
import { SHIELD_REDUCTION } from '../combat/shield';
import { isMeleeSlot } from '../data/weapons';
import type { Design } from './designs';
import { VENOM_FOR, WOUNDED } from './elements';
import { numbersOf } from './numbers';

/** the fights: the first blow, out of the blue; one against one; a hard one, in which one has to block and roll too; against the shield of an elite, half of
 *  the blows from the front; against the dead; against several at once, with one always within reach of the next; a campaign far from any workbench; how unhurt one
 *  comes out of it; and the last blows, at somebody wounded who makes off: he is gone before fire or venom could do anything */
export const FIGHTS = ['first', 'duel', 'pressed', 'shield', 'undead', 'pack', 'campaign', 'unhurt', 'last'] as const;
export type Fight = (typeof FIGHTS)[number];

/** the stamina that is left for blows in a hard fight, each second (14 come back: a block takes 14, a roll 25) */
const LEFT_FOR_BLOWS = 8.5;
/** the blows of a campaign, and how many a plain weapon stays sharp for (wearPerUse takes 2 of 100) */
const BLOWS = 75, SHARP_FOR = 50;
/** what a middling foe does to one: so much health a second */
const FOE = 0.6;

export function worthOf(design: Design, rune = false): Record<Fight, number> {
  const n = numbersOf(design, { rune }), blunt = numbersOf(design, { rune, condition: 0 });
  // (from the first blow to the last, some of them on somebody badly wounded)
  const blow = n.dmg * (1 + n.burn) / (1 - WOUNDED + WOUNDED / (1 + n.grim)), rate = 1 / n.cd;
  // what venom does a second as long as it is kept going, which any fight does
  const seeps = n.dmg * n.venom / VENOM_FOR;
  const sharp = isMeleeSlot(design.kind) ? Math.min(1, SHARP_FOR / n.wear / BLOWS) : 1;
  const through = SHIELD_REDUCTION + (1 - SHIELD_REDUCTION) * n.pierce;
  return {
    first: n.dmg * (1 + n.burn + n.venom),
    duel: blow * rate + seeps,
    pressed: blow * (n.stamina ? Math.min(rate, LEFT_FOR_BLOWS / n.stamina) : rate) + seeps,
    shield: (blow * rate + seeps) * (1 + through) / 2,
    undead: blow * rate * n.undead, // (there is no poisoning them)
    pack: blow * rate * (1 + n.leap) + seeps,
    campaign: (blow * rate + seeps) * (sharp + (1 - sharp) * blunt.dmg / n.dmg),
    unhurt: 1 / Math.max(0.1, 1 - n.slow / 2 - n.heal * rate / FOE),
    last: n.dmg * (1 + n.grim) * rate,
  };
}
