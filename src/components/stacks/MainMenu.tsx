'use client';
// The main menu: the saved game to go on with, or a new one to begin. There is one save to an account, and one for a guest
// in this browser.
import { useMemo, useState } from 'react';
import { QUESTS } from '@/game/data/quests';
import { levelFromXp, RANKS, rankFromTotalLevel, SKILLS } from '@/game/data/ranks';
import { mosaicIn } from '@/game/mosaic/old';
import { stageNewGamePlus } from '@/game/ngPlus';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { SaveGame } from '@/game/types';
import { Masthead, useKnightAtTheDoor } from '../door/FrontDoor';
import { knightOf, RICHARD } from '../door/knight';
import { ask, Bar, Button, Card } from '../ui/kit';
import { useSavedGame, type Trouble } from './useSavedGame';

/** A new game may begin with what one has learned once one stands at the top. */
const TOP_RANK = RANKS[RANKS.length - 1].name;

const rankOf = ({ xp, completedQuests, cedricCaptures }: SaveGame) =>
  rankFromTotalLevel(SKILLS.reduce((sum, { id }) => sum + levelFromXp(xp?.[id] ?? 0), 0), completedQuests ?? [], cedricCaptures ?? 0).name;
const dayOf = (save: SaveGame) => (save.dayCount ?? 0) + 1;

export default function MainMenu() {
  const user = useAppStore((s) => s.user);
  const guest = useAppStore((s) => s.guest);
  const push = useAppStore((s) => s.push);
  const resetTo = useAppStore((s) => s.resetTo);
  const setUser = useAppStore((s) => s.setUser);
  const loadFromSave = useGameStore((s) => s.loadFromSave);
  const { save, damaged, trouble, checked, reading, canGoOn, onRecord, fetchNow, tryAgain, recovered, dropRecovered } = useSavedGame();
  useKnightAtTheDoor(useMemo(() => (save ? knightOf(save) : checked ? RICHARD : null), [save, checked]));

  /** Does what can take a second with an older save, whose shield has to be laid first (mosaic/old.ts): the browser gets a
   *  moment to show that it was asked for, before the page stands still. */
  const [opening, setOpening] = useState(false), busy = reading || opening;
  async function open(act: () => void) {
    setOpening(true);
    await new Promise((done) => { setTimeout(done, 50); });
    try { act(); } finally { setOpening(false); }
  }

  async function goOn() {
    const now = await fetchNow();
    if (!now) return; // (it never begins a new game instead: CLN-09)
    await open(() => {
      loadFromSave(now);
      push('game');
    });
  }

  /** F-08b · what the crash left is the session to save now: marked dirty, so that the autosave writes it over the older save */
  const restore = (session: SaveGame) => open(() => {
    loadFromSave(session);
    useGameStore.setState({ dirty: true });
    dropRecovered();
    push('game');
  });

  const holdfast = save ? `${save.character.name}'s holdfast` : 'The holdfast you have saved';

  async function beginAnew() {
    if (onRecord && !(await ask({
      title: 'Begin a new tale?', words: `${holdfast} makes room for it, and cannot be brought back.`,
      yes: 'Begin anew', no: 'Keep it', danger: true,
    }))) return;
    push('create');
  }

  async function beginNewGamePlus(from: SaveGame) {
    if (!(await ask({
      title: 'Begin New Game+?', words: `Your skills and your great hall come with you, shields, talents and all. All else begins anew: ${holdfast} makes room for it, and cannot be brought back.`,
      yes: 'Begin anew', no: 'Keep it', danger: true,
    }))) return;
    await open(() => {
      stageNewGamePlus({ xp: from.xp, mosaic: mosaicIn(from) });
      push('create');
    });
  }

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null); // (nor a guest any longer)
    resetTo('auth');
  }

  return (
    <>
      <div className="door-page">
        <Masthead>{user ? `Welcome, ${user.username} of the realm` : undefined}</Masthead>
        <nav className="door-menu" aria-label="Main menu">
          {canGoOn && (
            <Button kind="main" mark="keep" large onClick={goOn} disabled={busy}>
              <span>
                {busy ? 'Reading the chronicles…' : 'Return to the realm'}
                {save && <small className="under whose">{save.character.name}, day {dayOf(save)}</small>}
              </span>
            </Button>
          )}
          {recovered && (
            <Button mark="scroll" large disabled={busy} onClick={() => restore(recovered)}>
              Restore lost session <small className="last">day {dayOf(recovered)}</small>
            </Button>
          )}
          <Button kind={canGoOn ? undefined : 'main'} mark="sword" large onClick={beginAnew}>Begin a new tale</Button>
          {save && (rankOf(save) === TOP_RANK || save.war?.ending) && <Button mark="crown" large disabled={busy} onClick={() => beginNewGamePlus(save)}>Begin New Game+</Button>}
          <Button mark="cog" large onClick={() => push('options')}>Options</Button>
          <Button mark="book" large onClick={() => push('help')}>How to play</Button>
          <Button mark="people" large onClick={() => push('credits')}>Credits</Button>
          <Button kind="quiet" onClick={signOut}>{user ? 'Sign out' : 'Back to the gates'}</Button>
        </nav>
      </div>
      {save && <SaveCard save={save} guest={guest} restored={trouble?.kind === 'restored'} damaged={damaged} />}
      {trouble && trouble.kind !== 'restored' && <TroubleCard trouble={trouble} onAgain={tryAgain} />}
    </>
  );
}

/** What is in the saved game. */
function SaveCard({ save, guest, restored, damaged }: { save: SaveGame; guest: boolean; restored: boolean; damaged: boolean }) {
  const done = save.completedQuests ?? [];
  const next = QUESTS.findIndex(({ id }) => !done.includes(id)); // (-1 when there is none left)
  const counts = [
    ['Pieces', save.buildings.length], ['Kin', save.villagers?.length ?? 0], ['Gold', (save.inventory.gold ?? 0).toLocaleString()],
  ] as const;
  return (
    <Card className="door-card" title={save.character.name}>
      <p>{rankOf(save)}, day {dayOf(save)}</p>
      <p>{next < 0 ? 'The chronicle is told' : `Chapter ${next + 1}: ${QUESTS[next].name}`}</p>
      <Bar of="renown" value={next < 0 ? 1 : next / QUESTS.length} />
      <dl>{counts.map(([what, many]) => <div key={what}><dt>{what}</dt><dd>{many}</dd></div>)}</dl>
      {restored && <small>The latest save could not be read, so this is the one before it.</small>}
      {damaged && <small>Some of it was damaged and had to be left out. The rest is as you left it.</small>}
      {guest && <small>Kept in this browser only. Sign in to carry it from machine to machine.</small>}
    </Card>
  );
}

function TroubleCard({ trouble: { kind, problem }, onAgain }: { trouble: Exclude<Trouble, { kind: 'restored' }>; onAgain: () => void }) {
  const lost = kind === 'corrupt';
  return (
    <Card className="door-card" alert title={lost ? 'Your holdfast could not be read' : 'Your holdfast could not be fetched'}>
      <p>{problem[0].toUpperCase() + problem.slice(1)}. {lost ? 'It has been left untouched.' : 'Nothing has been changed.'}</p>
      {!lost && <Button onClick={onAgain}>Try again</Button>}
    </Card>
  );
}
