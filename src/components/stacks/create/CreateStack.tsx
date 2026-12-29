'use client';
// Making a knight: what they look like, their calling, and how hard a journey it will be, a page for each. All the while they
// stand beside the window in whatever has been picked, to be turned round (door/Turntable.tsx).
import { useEffect, useMemo, useState } from 'react';
import { PAINTS } from '@/game/data/colours';
import { consumeNewGamePlus } from '@/game/ngPlus';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig, DifficultyId } from '@/game/types';
import { preloadClip } from '@/lib/minifigRig';
import Paints from '../../character/looks/Paints';
import { useKnightAtTheDoor } from '../../door/FrontDoor';
import Turntable from '../../door/Turntable';
import { Button, Sheet, Tabs } from '../../ui/kit';
import { useStackEscape } from '../useStackEscape';
import CallingPage from './CallingPage';
import { CALLING_SHOWN } from './callings';
import JourneyPage from './JourneyPage';
import { anyColours, anyLook, firstLook, genderOf } from './looks';
import LooksPage from './LooksPage';

const PAGES = [
  { id: 'looks', name: 'Looks', mark: 'helm' },
  { id: 'colours', name: 'Colors', mark: 'palette' },
  { id: 'calling', name: 'Calling', mark: 'hammer' },
  { id: 'journey', name: 'Journey', mark: 'gate' },
] as const;
type Page = (typeof PAGES)[number]['id'];

const NAMELESS = 'Wanderer';

export default function CreateStack() {
  const pop = useAppStore((s) => s.pop);
  const push = useAppStore((s) => s.push);
  const newGame = useGameStore((s) => s.newGame);
  const startNewGamePlus = useGameStore((s) => s.startNewGamePlus);
  // what comes along into a New Game+: taken once, so that nobody who comes here again by another way has it too
  const [carried] = useState(consumeNewGamePlus);
  const [knight, setKnight] = useState(firstLook);
  const [difficulty, setDifficulty] = useState<DifficultyId>('normal');
  const [open, setOpen] = useState<Page>('looks');
  const [walks, setWalks] = useState(false);
  const [taken, setTaken] = useState(0); // (how many times a calling has been taken up)

  const change = (what: Partial<CharacterConfig>) => setKnight((was) => ({ ...was, ...what }));
  const at = PAGES.findIndex(({ id }) => id === open), last = at === PAGES.length - 1;
  const back = () => (at ? setOpen(PAGES[at - 1].id) : pop());
  const next = () => setOpen(PAGES[at + 1].id);
  useStackEscape(back);

  // at their calling they show what it is done with
  const calling = knight.classId!, { holds, shield = false } = CALLING_SHOWN[open === 'calling' ? calling : 'wanderer'];
  const swings = holds === 'fists' ? 0 : taken;
  useEffect(() => { preloadClip('anim_g_swordswish'); }, []);
  useKnightAtTheDoor(useMemo(() => ({
    look: knight, weapon: holds, design: null, shield, helmet: false, plate: null, walks, near: open === 'looks', swings,
  }), [knight, holds, shield, walks, open, swings]));

  const name = knight.name.trim() || NAMELESS;
  function setOut() {
    const who = { ...knight, name };
    if (carried) startNewGamePlus(who, carried, difficulty);
    else newGame(who, difficulty);
    push('game');
  }

  return (
    <>
      <Turntable walks={walks} onWalk={setWalks} />
      <Sheet
        title={carried ? 'A new legend' : 'Your knight'}
        tabs={<Tabs label="Your knight" tabs={PAGES} on={open} onPick={setOpen} />}
        page={PAGES[at].name}
        foot={
          <>
            <Button mark="back" brief onClick={back}>Back</Button>
            {open === 'looks' && <Button mark="star" brief onClick={() => change(anyLook(genderOf(knight)))}>Surprise me</Button>}
            {open === 'colours' && <Button mark="star" brief onClick={() => change(anyColours())}>Surprise me</Button>}
            {last ? <Button kind="main" mark="sword" className="last" onClick={setOut}>Take up the road</Button>
              : <Button kind="main" className="last" onClick={next}>Next</Button>}
          </>
        }
      >
        {open === 'looks' && <LooksPage knight={knight} nameless={NAMELESS} onChange={change} onDone={next} />}
        {open === 'colours' && <Paints paints={PAINTS} limbs={knight} onPaint={change} />}
        {open === 'calling' && <CallingPage calling={calling} onPick={(classId) => { change({ classId }); setTaken(taken + 1); }} />}
        {open === 'journey' && <JourneyPage name={name} calling={calling} again={!!carried} difficulty={difficulty} onPick={setDifficulty} />}
      </Sheet>
    </>
  );
}
