// The numbers a fight uses, out of what a weapon is: by which drawing it was made, of what, which jewels are in it, what it was
// quenched in and how worn it is.
import { meleeStatsOf, meleeTierItem, type MeleeStats } from '../data/melee';
import { RANGED } from '../data/ranged';
import { isMeleeSlot } from '../data/weapons';
import { PLANS, seatsIn, type Design } from './designs';
import { OF_ELEMENT, powerOf, takesElement, type Power } from './elements';
import { bothOf, glowOf, type Glow } from './jewels';
import { OF_GRIP, OF_METAL } from './materials';

export interface Numbers extends Omit<MeleeStats, 'wornDmg'>, Glow, Power {
  /** (the harm of an arrow let go at once; for all else the same as `dmg`) */
  snap: number;
  /** how fast it goes blunt: so many times what the plain one does */
  wear: number;
  /** its blows do so many times the harm to those who are dead already */
  undead: number;
}

/** what a rune does for a blow (one is for every sword, or every halberd, that one has) */
export const RUNE = 1.1;

const rounded = (n: number) => Math.round(n * 1000) / 1000;

/** What a weapon does without its metal, grip and jewels. (A shot takes no stamina, and reaches as far as it flies.) */
function plainly({ kind, plan }: Design, worn: boolean): MeleeStats & { snap: number } {
  if (!isMeleeSlot(kind)) {
    const { dmg, snap, cd } = RANGED[kind], { fine } = PLANS[plan];
    return { dmg: dmg * fine, snap: snap * fine, wornDmg: dmg * fine, cd, reach: Infinity, cone: 1, stamina: 0, sweep: false, charge: 1 };
  }
  // (a sword's and a halberd's rungs are what they have always been; a spear, which has none, is as fine as its drawing)
  const stats = meleeStatsOf(kind, plan);
  const dmg = (worn ? stats.wornDmg : stats.dmg) * (meleeTierItem(kind, plan) ? 1 : PLANS[plan].fine);
  return { ...stats, dmg, snap: dmg };
}

/** What `design` does in a fight. `condition` is 0 to 100: at 0 it is blunt, and does half of what it did. */
export function numbersOf(design: Design, { condition = 100, rune = false }: { condition?: number; rune?: boolean } = {}): Numbers {
  const { dmg, snap, cd, stamina, reach, cone, sweep, charge } = plainly(design, condition <= 0);
  const element = takesElement(design.kind) ? design.element : undefined, power = powerOf(element);
  const metal = OF_METAL[design.metal].lean, leans = [metal, OF_GRIP[design.grip].lean, element && OF_ELEMENT[element].lean];
  const times = (what: 'dmg' | 'cd' | 'stamina' | 'wear' | 'undead') => leans.reduce((product, lean) => product * (lean?.[what] ?? 1), 1);
  const glow = glowOf(design.jewels.slice(0, seatsIn(design)), metal.jewels);
  const harm = times('dmg') * (rune ? RUNE : 1);
  return {
    dmg: rounded(dmg * harm), snap: rounded(snap * harm),
    cd: rounded(cd * times('cd')), stamina: rounded(stamina * times('stamina')),
    reach, cone, sweep, charge,
    wear: times('wear'), undead: times('undead'),
    ...glow, pierce: bothOf(metal.pierce ?? 0, glow.pierce),
    ...power, burn: glow.burn + power.burn, slow: bothOf(glow.slow, power.slow),
  };
}
