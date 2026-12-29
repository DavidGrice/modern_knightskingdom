// The store's prisoners: whom the player has bound (SaveGame.prisoners). Who can be bound and what jails there are is
// game/prisoners/rules.ts's; this keeps them, and tells the player.
import { audio } from '@/lib/audio';
import { inSentence, theName } from '@/lib/words';
import { captainFree, leaderOf } from '../../captains';
import { BUILDABLE_BY_ID, isJail } from '../../data/buildables';
import { HIDEOUT_AT } from '../../data/hideouts';
import { worldEnv } from '../../env';
import { hideoutOf } from '../../hideouts';
import { ledOne, nameFor, toldOf, wordsFor } from '../../prisoners/rules';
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
}

export const createPrisonerSlice: SliceCreator<PrisonerSlice> = (set, get) => ({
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
    audio.playOnDemand('prison_door', 0.8);
    st.recordEvent('lockedUp', toldOf(led));
    st.notify(`${led.name} is locked up in ${theName(BUILDABLE_BY_ID[type].name)}.`, true, 'lock');
  },

  loseLed: (how, isOut) => {
    const st = get(), led = ledOne(st.prisoners);
    if (!led) return;
    const { band, captain, name } = led, { They } = wordsFor(led);
    const hideouts = band && captain ? captainFree(st.hideouts, band, captain, isOut(band)) : st.hideouts;
    set({ prisoners: st.prisoners.filter((p) => p !== led), hideouts, dirty: true });
    if (captain) st.recordEvent('captainFree', name);
    const home = band ? hideoutOf(hideouts, band) : undefined;
    const back = captain && home && leaderOf(home).n === captain.n
      ? ` ${They} will lead ${home.scouted ? HIDEOUT_AT[home.destination].band : 'the outlaws'} again.` : '';
    st.notify(`${how === 'ran' ? `${name} ran off while you lay senseless.` : `You let ${inSentence(name)} go.`}${back}`, false, 'boot');
  },
});
