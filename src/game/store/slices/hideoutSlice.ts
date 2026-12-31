// G-15a · the store's hideout slice: the outlaw bands as the days turn, as they are found, and as their raids are beaten
// off. What each does to the record is game/hideouts.ts's; this keeps it (SaveGame.hideouts) and tells the player. G-15b ·
// and, as each day turns, raises a band's stronghold as its strength calls for (game/strongholds.ts's fortifiedSites,
// kept with the other socket sites in `sites`). And who leads each band, as its captains rise and fall (game/captains.ts).
import { capital, inSentence } from '@/lib/words';
import { worldEnv } from '../../env';
import { onDayRollover } from '../../dayRollover';
import { HIDEOUT_AT } from '../../data/hideouts';
import { ITEMS } from '../../data/items';
import { WORLD_DESTINATION_BY_ID } from '../../data/worlds';
import { captainBack, captainFallen, captainOf, leaderOf, weaponLeft } from '../../captains';
import { captainGone, captainLost } from '../../captainWords';
import { SIEGE_STRENGTH, burntOut, falconFinds, grownHideouts, hideoutOf, weakenedHideouts } from '../../hideouts';
import { fortifiedSites } from '../../strongholds';
import { assaultState } from '../../assault';
import { siegeState } from '../../siegeCamp';
import type { CaptainDeed } from '../../types';
import type { SliceCreator } from './types';

/** how a hideout is found: the player came near it, his falcon saw it, or (G-19) a prisoner told of it */
export type ScoutedBy = 'visit' | 'falcon' | 'informant' | 'prisoner';

export interface HideoutSlice {
  /** a day has turned (dayRollover.ts): the bands grow — and G-15b, raise their strongholds — and a tamed falcon may
   *  find one */
  turnHideouts: (day: number) => void;
  /** the player learns of a hideout: it goes on the travel map and its band is named when it raids. Nothing to find while
   *  the band is scattered (strength 0). */
  scoutHideout: (destination: string, by: ScoutedBy) => void;
  /** a raid of this band's was beaten off, at home or at a settlement: it is a strength weaker */
  hideoutBeaten: (destination: string) => void;
  /** a band's captain has fallen, whoever did it: the next takes over, and the weapon they leave goes to the Armory. In a
   *  raid it is a strength weaker for it as well; not at its own camp, which would be gone at once if that was its last.
   *  `taken`: they did not fall, but the player has bound them. `unarmed`: they had only just got out of his jail, and left
   *  their weapon as they were caught the first time. */
  captainFalls: (destination: string, inRaid: boolean, taken?: boolean, unarmed?: boolean) => void;
  /** a fight is over with the captain who came after `n` others: still on their feet, they rise for what they did in it */
  captainReturns: (destination: string, n: number, deed: CaptainDeed) => void;
  /** a band's captain has come to defend its camp: from now on they and the player have met */
  captainDefends: (destination: string) => void;
  /** G-16a · the hideout burnt out: its band gone, and nothing grows there for `days` */
  burnHideout: (destination: string, days: number) => void;
}

export const createHideoutSlice: SliceCreator<HideoutSlice> = (set, get) => {
  // once, with the store: it outlives every session, and the day can turn wherever the player is and whatever he has
  // open. No game begun (the main menu), there are no bands to grow.
  onDayRollover((day) => { if (get().character) get().turnHideouts(day); });

  return {
    turnHideouts: (day) => {
      const was = get().hideouts;
      // G-16a · not the band whose camp the player is storming (an outlaw band's assault is known by its destination);
      // G-16b · nor the band he besieges
      const besieged = siegeState.on?.destination ?? null;
      const hideouts = grownHideouts(was, day, [assaultState.on?.id ?? null, besieged]);
      if (hideouts !== was) {
        set({ hideouts, dirty: true });
        // two steps of a band's growth are worth a word: when it is strong enough to be felt, if the player has yet to
        // find it — its cause, and where to look — and when it is strong enough to bring a ram
        for (const h of hideouts) {
          const before = hideoutOf(was, h.destination)?.strength ?? 0;
          const at = inSentence(WORLD_DESTINATION_BY_ID[h.destination].name);
          const band = h.scouted ? HIDEOUT_AT[h.destination].band : null;
          if (before < 2 && h.strength >= 2 && !band) {
            get().notify(`Travelers say that outlaws are gathering near ${at}. The longer you leave them alone, the more often they will raid you.`, false, 'warn');
            get().sendRaven({ kind: 'outlawsGrow', world: h.destination }, true);
          } else if (before < SIEGE_STRENGTH && h.strength >= SIEGE_STRENGTH) {
            get().notify(`${band ? capital(band) : `The outlaws near ${at}`} are strong enough now to bring a ram to your gate.`, true, 'warn');
            get().sendRaven({ kind: 'outlawsRam', world: h.destination, name: band ?? 'the outlaws' }, true);
          }
        }
      }
      // G-15b · every dawn, grown or not: so a save whose band stood at 3 before there were strongholds gains its own.
      // G-16b · but the walls he besieges, or storms where he stands, are left battered as they are (a knock-out's own
      // dawn finds him carried home, the siege ended: mended)
      const stormed = assaultState.on && assaultState.on.world === get().destination ? assaultState.on.id : null;
      const sites = fortifiedSites(get().sites, hideouts, [besieged, stormed]);
      if (sites !== get().sites) set({ sites, dirty: true });
      const found = get().falconTamed ? falconFinds(hideouts, day) : null;
      if (found) get().scoutHideout(found, 'falcon');
    },

    scoutHideout: (destination, by) => {
      const st = get();
      const h = hideoutOf(st.hideouts, destination);
      // (and none of a row for a site there is not: a save's, until its first dawn here — grownHideouts)
      if (!h || h.scouted || h.strength === 0 || !HIDEOUT_AT[destination]) return;
      set({ hideouts: st.hideouts.map((o) => (o === h ? { ...o, scouted: true } : o)), dirty: true });
      if (by === 'prisoner') return; // (who has said it to the player's face)
      const { band } = HIDEOUT_AT[destination];
      const at = inSentence(WORLD_DESTINATION_BY_ID[destination].name);
      const how = {
        visit: `You see fresh tracks. ${capital(band)} have their hideout here.`,
        falcon: `Your falcon found the hideout of ${band} at ${at}.`,
        informant: `Somebody tells you where ${band} have their hideout: at ${at}.`,
      }[by];
      st.notify(`${how} It is on your travel map now.`, true, 'pin');
    },

    hideoutBeaten: (destination) => {
      const st = get();
      const h = hideoutOf(st.hideouts, destination);
      if (!h || h.strength === 0) return;
      set({ hideouts: weakenedHideouts(st.hideouts, destination, worldEnv.dayCount), dirty: true });
      const site = HIDEOUT_AT[destination];
      const who = h.scouted && site ? capital(site.band) : 'The outlaws who came';
      st.notify(h.strength === 1 ? `${who} are beaten, for now.` : `${who} are weaker now. They have lost men.`);
    },

    captainFalls: (destination, inRaid, taken, unarmed) => {
      const st = get(), day = worldEnv.dayCount, h = hideoutOf(st.hideouts, destination), captain = h && captainOf(h);
      if (!captain) return;
      const hideouts = captainFallen(inRaid ? weakenedHideouts(st.hideouts, destination, day) : st.hideouts, destination, day, taken);
      const weapon = unarmed ? null : weaponLeft(captain), left = hideoutOf(hideouts, destination)!.strength;
      set({ hideouts, dirty: true });
      st.recordEvent(taken ? 'captainTaken' : 'captainFell', captain.called);
      st.swayPlace(destination, 'captain');
      if (weapon) st.grantArmory(weapon, 1);
      st.notify(captainLost(h.scouted ? HIDEOUT_AT[destination].band : null, inRaid ? left : null, weapon && ITEMS[weapon].name), true, 'swords');
    },

    captainReturns: (destination, n, deed) => {
      const st = get(), h = hideoutOf(st.hideouts, destination);
      if (!h || leaderOf(h).n !== n) return;
      const hideouts = captainBack(st.hideouts, destination, deed, worldEnv.dayCount);
      set({ hideouts, dirty: true });
      st.notify(captainGone(destination, leaderOf(h), leaderOf(hideoutOf(hideouts, destination)!)), true, 'warn');
    },

    captainDefends: (destination) => {
      set({ hideouts: captainBack(get().hideouts, destination, 'defended', worldEnv.dayCount), dirty: true });
    },

    burnHideout: (destination, days) => {
      set({ hideouts: burntOut(get().hideouts, destination, worldEnv.dayCount + days), dirty: true });
    },
  };
};
