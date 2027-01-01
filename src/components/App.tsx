'use client';
import { useEffect } from 'react';
import { useAppStore, currentScreen } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { audio } from '@/lib/audio';
import { music } from '@/lib/music';
import { installErrorLog } from '@/lib/errorLog';
import type { ScreenName } from '@/game/types';
import type { Stands } from '@/skins/view';
import AuthStack from './stacks/AuthStack';
import MainMenu from './stacks/MainMenu';
import OptionsStack from './stacks/options/OptionsStack';
import CreditsStack from './stacks/CreditsStack';
import CreateStack from './stacks/create/CreateStack';
import GameScreen from './stacks/GameScreen';
import DeedsStack from './stacks/deeds/DeedsStack';
import HelpStack from './stacks/HelpStack';
import FrontDoor from './door/FrontDoor';
import DoorPads from './fps/DoorPads';
import { Asking } from './ui/kit';
import Quality from './ui/Quality';
import Dressed from '@/skins/Dressed';

export default function App() {
  const screen = useAppStore(currentScreen), stands = AT_THE_DOOR[screen];
  const playing = useAppStore((s) => s.screens.includes('game'));
  const setUser = useAppStore((s) => s.setUser);
  const resetTo = useAppStore((s) => s.resetTo);
  const settings = useAppStore((s) => s.settings);

  // F-06 · from now on every error that reaches the window is kept, with its stack (window.__kkerrors)
  useEffect(() => installErrorLog(), []);

  // restore an existing session on startup
  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => {
        if (d.user) {
          setUser(d.user, d.hasSave);
          resetTo('menu');
        }
      })
      .catch(() => {});
  }, [setUser, resetTo]);

  useEffect(() => {
    audio.setVolumes(settings.masterVolume, settings.sfxVolume, settings.musicVolume);
  }, [settings.masterVolume, settings.sfxVolume, settings.musicVolume]);
  useEffect(() => {
    audio.barksMuted = settings.muteBarks;
  }, [settings.muteBarks]);

  // The music: at the front door the title's. In the game the world says which (world/Music.tsx), and it stays, only softer,
  // through the pause and the screens one opens from there.
  const inGame = useAppStore((s) => s.screens.includes('game')), paused = useGameStore((s) => s.paused);
  useEffect(() => { music.setVolumes(settings.masterVolume, settings.scoreVolume); }, [settings.masterVolume, settings.scoreVolume]);
  useEffect(() => { if (!inGame) music.want('title'); }, [inGame]);
  useEffect(() => { music.setSoft(inGame && (paused || screen !== 'game')); }, [inGame, paused, screen]);
  useEffect(() => {
    const look = () => music.setAway(document.hidden);
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);

  // one-time audio unlock + preload on first interaction
  useEffect(() => {
    const unlock = () => {
      audio.preload();
      music.unlock();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  return (
    <Dressed>
      <Quality />
      {/* (the game stays under whatever is opened out of it, and rests there: taken down, its world would have to be loaded
          again, and an attack on the homestead would be gone with it) */}
      {playing && <GameScreen covered={screen !== 'game'} />}
      {stands && <FrontDoor stands={stands}><Screen name={screen} /></FrontDoor>}
      {stands && <DoorPads />}
      <Asking />
    </Dressed>
  );
}

/** the screens that stand at the front door (door/FrontDoor.tsx), and what each puts up there */
const AT_THE_DOOR: Partial<Record<ScreenName, Stands>> = {
  auth: 'menu', menu: 'menu', options: 'window', credits: 'window', help: 'window', stats: 'window', create: 'stage',
};

function Screen({ name }: { name: ScreenName }) {
  switch (name) {
    case 'auth': return <AuthStack />;
    case 'menu': return <MainMenu />;
    case 'options': return <OptionsStack />;
    case 'credits': return <CreditsStack />;
    case 'create': return <CreateStack />;
    case 'game': return null; // (it stands at no door: App has it)
    case 'stats': return <DeedsStack />;
    case 'help': return <HelpStack />;
  }
}
