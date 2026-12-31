// The store's prisoners: whom the player has bound (SaveGame.prisoners). Who can be bound and what jails there are is
// game/prisoners/rules.ts's; this keeps them, and tells the player.
import { inSentence, listed, theName } from '@/lib/words';
import { captainFree, captainNo, leaderOf } from '../../captains';
import { BUILDABLE_BY_ID, isJail } from '../../data/buildables';
import { ransomOf, thanksFor, type Fate } from '../../data/fates';
import { HIDEOUT_AT } from '../../data/hideouts';
import { worldEnv } from '../../env';
import { hideoutOf } from '../../hideouts';
import { heldIn, jailsOf, ledOne, lookOf, nameFor, takesOneMore, toldOf, warningOf, wordsFor } from '../../prisoners/rules';
import type { Prisoner } from '../../types';
import type { SliceCreator } from './types';

export interface PrisonerSlice {
  /** the player has bound somebody, and leads them from now on; a captain has a name already */
  takePrisoner: (who: Pick<Prisoner, 'kind' | 'band' | 'captain' | 'told'> & { name?: string }) => void;
  /** whoever the player leads is locked up in this jail */
  lockUp: (jail: string) => void;
  /** whoever the player leads is gone: he let them go, or they ran as he was struck down. `isOut`: whether a captain of that band
   *  stands before him now (combat/captain.ts) */
  loseLed: (how: 'let go' | 'ran', isOut: (band: string) => boolean) => void;
  /** whoever sat in a jail that does not stand any more is free (one that is only being moved holds them): who that is */
  jailsHold: (isOut: (band: string) => boolean) => Prisoner[];
  /** everybody in this jail breaks out: who that is */
  breakOut: (jail: string, isOut: (band: string) => boolean) => Prisoner[];
  /** one of them has told what they know: where their band has its camp is on the map from now on */
  hearPrisoner: (id: number) => void;
  /** the player has decided what becomes of one of them, who leaves the jail for good and stands at (x, z). Whether it could be: to
   *  live here they need a bed */
  settlePrisoner: (id: number, fate: Fate, isOut: (band: string) => boolean, at: { x: number; z: number }) => boolean;
}

export const createPrisonerSlice: SliceCreator<PrisonerSlice> = (set, get) => {
  /** they are prisoners no more, and a captain among them leads the band again, if it is still theirs; gives back what there is to
   *  say of that. `how` they came free, if the Chronicle has that already, and not only that such a captain is */
  const release = (gone: readonly Prisoner[], isOut: (band: string) => boolean, how?: 'escaped' | 'ransomed'): string => {
    const st = get(), captains = gone.filter(({ band, captain }) => band && captain);
    const hideouts = captains.reduce((rows, { band, captain }) => captainFree(rows, band!, captain!, isOut(band!), how), st.hideouts);
    set({ prisoners: st.prisoners.filter((p) => !gone.includes(p)), hideouts, dirty: true });
    if (!how) for (const { name } of captains) st.recordEvent('captainFree', name);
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
      const taken: Prisoner = { ...who, id, name: name ?? nameFor(who.kind, [...st.prisoners, ...st.villagers].map((one) => one.name), day), day, jail: null };
      set({ prisoners: [...st.prisoners, taken], dirty: true });
      st.notify(`You have bound ${toldOf(taken)}. Lead ${wordsFor(taken).them} to a jail of yours.`, true, 'lock');
    },

    lockUp: (jail) => {
      const st = get(), led = ledOne(st.prisoners), type = st.buildings.find(({ id }) => id === jail)?.type;
      if (!led || !type || !isJail(type) || !takesOneMore({ id: jail, type }, st.prisoners)) return;
      const prisoners = st.prisoners.map((p) => (p === led ? { ...p, jail } : p));
      set({ prisoners, dirty: true });
      st.recordEvent('lockedUp', toldOf(led));
      const warning = warningOf({ id: jail, type }, heldIn({ id: jail }, prisoners).length);
      st.notify(`${led.name} is locked up in ${theName(BUILDABLE_BY_ID[type].name)}.${warning}`, true, warning ? 'warn' : 'lock');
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
      if (!gone.length) return gone;
      const back = release(gone, isOut);
      const free = gone.length > 1 ? 'They are' : `${wordsFor(gone[0]).They} is`, isOne = gone.every(({ jail }) => jail === gone[0].jail);
      st.notify(`${isOne ? 'The jail' : 'The jails'} that held ${listed(gone.map(({ name }) => name))} ${isOne ? 'does' : 'do'} not stand any more. ${free} free.${back}`, false, 'boot');
      return gone;
    },

    breakOut: (jail, isOut) => {
      const st = get(), type = st.buildings.find(({ id }) => id === jail)?.type, gone = type ? heldIn({ id: jail }, st.prisoners) : [];
      if (!gone.length) return gone;
      const back = release(gone, isOut, 'escaped'), names = listed(gone.map(({ name }) => name)), from = theName(BUILDABLE_BY_ID[type!].name);
      st.recordEvent('brokeOut', listed(gone.map(toldOf)));
      st.notify(st.destination ? `Word from home: ${names} broke out of ${from} in the night.${back}`
        : `${names} broke out of ${from}! Do not let ${gone.length > 1 ? 'them' : wordsFor(gone[0]).them} get away.${back}`, true, 'warn');
      return gone;
    },

    hearPrisoner: (id) => {
      const st = get(), p = st.prisoners.find((one) => one.id === id);
      if (!p || p.told) return;
      set({ prisoners: st.prisoners.map((one) => (one === p ? { ...p, told: true } : one)), dirty: true });
      if (p.band) st.scoutHideout(p.band, 'prisoner');
    },

    settlePrisoner: (id, fate, isOut, at) => {
      const st = get(), p = st.prisoners.find((one) => one.id === id);
      if (!p?.jail) return false;
      const captain = p.band && p.captain ? captainNo(p.band, p.captain) : null;
      if (fate === 'ransom') {
        const gold = ransomOf(p, st.gifts), back = release([p], isOut, 'ransomed');
        st.addItems({ gold }, 'grant');
        st.recordEvent('ransomed', toldOf(p));
        st.notify(`${p.name} pays ${gold} gold and is free.${back}`, true, 'coin');
        return true;
      }
      if (fate === 'home') {
        // (nobody is a captain any more who lives here)
        const { name: _, ...look } = lookOf(p);
        if (!st.takeInTraveler(captain?.name ?? p.name, look, at, 'wonOver')) return false;
        set({ prisoners: get().prisoners.filter((one) => one.id !== id) });
        return true;
      }
      const [house, more, kind] = fate === 'leo' ? ['King Leo', 1, 'toLeo'] as const : ['Cedric', -1, 'toCedric'] as const, was = st.allegiance;
      set({ prisoners: st.prisoners.filter((one) => one !== p), dirty: true });
      st.recordEvent(kind, toldOf(p));
      if (p.band) st.swayPlace(p.band, 'prisoner', fate === 'leo' ? 'leo' : 'cedric');
      st.shiftAllegiance(more * thanksFor(p), `You handed ${p.name} to ${house}`);
      // (who trusts the player as much as anybody can has nothing to add)
      if (get().allegiance === was) st.notify(`You handed ${p.name} to ${house}.`, true, fate === 'leo' ? 'crown' : 'bull');
      return true;
    },
  };
};
