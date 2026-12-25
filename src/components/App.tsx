'use client';
import { useEffect } from 'react';
import { useAppStore, currentScreen } from '@/game/store/appStore';
import { audio } from '@/lib/audio';
import { installErrorLog } from '@/lib/errorLog';
import type { ScreenName } from '@/game/types';
import AuthStack from './stacks/AuthStack';
import MainMenu from './stacks/MainMenu';
import OptionsStack from './stacks/OptionsStack';
import CreditsStack from './stacks/CreditsStack';
import CharacterCreator from './stacks/CharacterCreator';
import GameScreen from './stacks/GameScreen';
import StatsStack from './stacks/StatsStack';
import HelpStack from './stacks/HelpStack';
import FrontDoor from './door/FrontDoor';
import { Asking } from './ui/kit';
import { KkIconSprite } from './ui/KkIcon';
import UiTheme from './ui/UiTheme';
import Dressed from '@/skins/Dressed';

export default function App() {
  const screen = useAppStore(currentScreen);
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
  // G-09 · Options > Sound's 'mute barks'
  useEffect(() => {
    audio.barksMuted = settings.muteBarks;
  }, [settings.muteBarks]);

  // one-time audio unlock + preload on first interaction
  useEffect(() => {
    const unlock = () => {
      audio.preload();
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
      {/* what the screens that are not made of the kit yet go by: the sheet of symbols, and the style as an attribute */}
      <KkIconSprite />
      <UiTheme />
      {AT_THE_DOOR.has(screen) ? <FrontDoor><Screen name={screen} /></FrontDoor> : <Screen name={screen} />}
      <Asking />
    </Dressed>
  );
}

/** the screens that stand at the front door (door/FrontDoor.tsx) */
const AT_THE_DOOR: ReadonlySet<ScreenName> = new Set(['auth', 'menu', 'credits', 'help']);

function Screen({ name }: { name: ScreenName }) {
  switch (name) {
    case 'auth': return <AuthStack />;
    case 'menu': return <MainMenu />;
    case 'options': return <OptionsStack />;
    case 'credits': return <CreditsStack />;
    case 'create': return <CharacterCreator />;
    case 'game': return <GameScreen />;
    case 'stats': return <StatsStack />;
    case 'help': return <HelpStack />;
  }
}
