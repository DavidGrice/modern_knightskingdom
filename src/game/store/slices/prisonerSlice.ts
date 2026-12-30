// The store's prisoners: whom the player has bound (SaveGame.prisoners). Who can be bound and what jails there are is
// game/prisoners/rules.ts's; this keeps them, and tells the player.
import { inSentence, listed, theName } from '@/lib/words';
import { captainFree, leaderOf } from '../../captains';
import { BUILDABLE_BY_ID, isJail } from '../../data/buildables';
import { HIDEOUT_AT } from '../../data/hideouts';
import { worldEnv } from '../../env';
import { hideoutOf } from '../../hideouts';
import { jailsOf, ledOne, nameFor, toldOf, wordsFor } from '../../prisoners/rules';
import type { Prisoner } from '../../types';
import type { SliceCreator } from './types';

export interface PrisonerSlice {
  /** the player has bound somebody, and leads them from now on; a captain has a name already */
  takePrisoner: (who: Pick<Prisoner, 'kind' | 'band' | 'captain'> & { name?: string }) => void;
  /** whoever the player leads is locked up in this jail */
  lockUp: (jail: string) => void;
  /** whoever the player leads is gone: he let them go, or they ran as he was struck down. `isOut`: whether a captain of that band
   *  stands before him now (combat/captain.ts) */
  loseLed: (how: 'let go' | 'ran', isOut: (band: string) => boolean) => void;
  /** whoever sat in a jail that does not stand any more is free (one that is only being moved holds them) */
  jailsHold: (isOut: (band: string) => boolean) => void;
}

export const createPrisonerSlice: SliceCreator<PrisonerSlice> = (set, get) => {
  /** they are prisoners no more, and a captain among them leads the band again, if it is still theirs; gives back what there is to
   *  say of that */
  const release = (gone: readonly Prisoner[], isOut: (band: string) => boolean): string => {
    const st = get(), captains = gone.filter(({ band, captain }) => band && captain);
    const hideouts = captains.reduce((rows, { band, captain }) => captainFree(rows, band!, captain!, isOut(band!)), st.hideouts);
    set({ prisoners: st.prisoners.filter((p) => !gone.includes(p)), hideouts, dirty: true });
    for (const { name } of captains) st.recordEvent('captainFree', name);
    return captains.map((p) => {
      const home = hideoutOf(hideouts, p.band!);
      return home && leaderOf(home).n === p.captain!.n
        ? ` ${gone.length > 1 ? p.name : wordsFor(p).They} will lead ${home.scouted ? HIDEOUT_AT[home.destination].band : 'the outlaws'} again.` : '';
    }).join('');
  };

  return {
    takePrisoner: ({ name, ...who }) => {
      const st = get(), day = worldEnv.dayCount;
      if (ledOne(st.prisoners)) return;
      const id = Math.max(0, ...st.prisoners.map((p) => p.id)) + 1;
      const taken: Prisoner = { ...who, id, name: name ?? nameFor(who.kind, st.prisoners, day), day, jail: null };
      set({ prisoners: [...st.prisoners, taken], dirty: true });
      st.notify(`You have bound ${toldOf(taken)}. Lead ${wordsFor(taken).them} to a jail of yours.`, true, 'lock');
    },

    lockUp: (jail) => {
      const st = get(), led = ledOne(st.prisoners), type = st.buildings.find(({ id }) => id === jail)?.type;
      if (!led || !type || !isJail(type)) return;
      set({ prisoners: st.prisoners.map((p) => (p === led ? { ...p, jail } : p)), dirty: true });
      st.recordEvent('lockedUp', toldOf(led));
      st.notify(`${led.name} is locked up in ${theName(BUILDABLE_BY_ID[type].name)}.`, true, 'lock');
    },

    loseLed: (how, isOut) => {
      const st = get(), led = ledOne(st.prisoners);
      if (!led) return;
      const back = release([led], isOut);
      st.notify(`${how === 'ran' ? `${led.name} ran off while you lay senseless.` : `You let ${inSentence(led.name)} go.`}${back}`, false, 'boot');
    },

    jailsHold: (isOut) => {
      const st = get(), standing = new Set(jailsOf(st.buildings).map(({ id }) => id));
      const gone = st.prisoners.filter(({ jail }) => jail !== null && !standing.has(jail) && jail !== st.movingBuilding?.id);
      if (!gone.length) return;
      const back = release(gone, isOut);
      const free = gone.length > 1 ? 'They are' : `${wordsFor(gone[0]).They} is`, isOne = gone.every(({ jail }) => jail === gone[0].jail);
      st.notify(`${isOne ? 'The jail' : 'The jails'} that held ${listed(gone.map(({ name }) => name))} ${isOne ? 'does' : 'do'} not stand any more. ${free} free.${back}`, false, 'boot');
    },
  };
};
