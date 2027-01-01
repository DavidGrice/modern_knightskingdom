'use client';
import { useCallback, useEffect, useState } from 'react';
import { useAppStore } from '@/game/store/appStore';
import type { SaveGame } from '@/game/types';
import { dropRecoverySave, fetchSave, hasGuestSave, hasShadowSave, readRecoverySave, type SaveResult } from '@/lib/save';

/** CLN-09 · what is the matter with a save that is there: it could not be fetched just now, or cannot be read at all (told
 *  for what it is, never taken for "no save", which would begin a new game over it), or it is the one before the latest,
 *  which could not be read. */
export type Trouble = { kind: 'error' | 'corrupt'; problem: string } | { kind: 'restored' };

/** The saved game of whoever is at the menu: the guest's in this browser, or the account's on the server. */
export function useSavedGame() {
  const guest = useAppStore((s) => s.guest);
  const account = useAppStore((s) => (s.guest ? null : s.user?.id ?? null));
  // signed in, `hasSave` is the server's word that it holds one, readable or not
  const hasSave = useAppStore((s) => s.hasSave);
  const setHasSave = useAppStore((s) => s.setHasSave);
  const [save, setSave] = useState<SaveGame | null>(null);
  const [damaged, setDamaged] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [checked, setChecked] = useState(false);
  const [reading, setReading] = useState(false);
  const [tries, setTries] = useState(0);
  // F-08b · the game as it was when it crashed (lib/save.ts's recovery slot), read once
  const [crashed] = useState(() => readRecoverySave(account));

  const take = useCallback((r: SaveResult) => {
    if (r.status === 'ok') {
      setSave(r.save);
      setDamaged(!!r.damaged);
      setTrouble(r.restored ? { kind: 'restored' } : null);
      // F-08b · it may be a shadow copy the server had not heard of (fetchSave's reconcile): there is one now
      if (!guest) setHasSave(true);
      return;
    }
    setSave(null);
    if (r.status !== 'none') { setTrouble({ kind: r.status, problem: r.problem }); return; }
    setTrouble(null);
    if (!guest) setHasSave(false);
  }, [guest, setHasSave]);

  // read as the menu opens, and again on "Try again"
  useEffect(() => {
    let wanted = true;
    // F-08b · a signed-in player's shadow copy is looked at even when the server has no save
    const present = guest ? hasGuestSave() : hasSave || hasShadowSave(account);
    if (!present) { setChecked(true); return; }
    fetchSave(guest, account).then((r) => {
      if (!wanted) return;
      take(r);
      setChecked(true);
    });
    return () => { wanted = false; };
  }, [guest, account, hasSave, take, tries]);

  /** the save as it is now, to go on with; null if there is trouble with it, which is shown then */
  const fetchNow = useCallback(async (): Promise<SaveGame | null> => {
    setReading(true);
    const r = await fetchSave(guest, account);
    setReading(false);
    if (r.status === 'ok') return r.save;
    take(r);
    return null;
  }, [guest, account, take]);

  const newer = !!crashed && (crashed.savedAt ?? 0) > (save?.savedAt ?? 0);
  return {
    save,
    /** some of it could not be used, and is not in it */
    damaged,
    trouble,
    /** it has been looked for */
    checked,
    /** it is being fetched to go on with */
    reading,
    /** there is one to go on with */
    canGoOn: (guest ? checked && !!save : hasSave) && trouble?.kind !== 'corrupt',
    /** there is one, whether it can be read or not: a new game would take its place */
    onRecord: guest ? hasGuestSave() : hasSave,
    fetchNow,
    tryAgain: () => setTries((n) => n + 1),
    /** F-08b · a session newer than the save, from before a crash: offered, never loaded by itself, and only once the save
     *  has been read, or is known to be none or unreadable (one that could not be fetched says nothing of how old it is) */
    recovered: checked && newer && trouble?.kind !== 'error' ? crashed : null,
    dropRecovered: () => dropRecoverySave(account),
  };
}
