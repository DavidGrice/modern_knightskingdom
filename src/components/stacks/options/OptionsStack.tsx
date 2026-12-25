'use client';
// The options, from the menu and from a game that rests: a page for each kind of them, all kept at once (appStore.ts).
import { useState } from 'react';
import { useAppStore } from '@/game/store/appStore';
import { Sheet, Tabs } from '../../ui/kit';
import { useStackEscape } from '../useStackEscape';
import ControlsPage from './ControlsPage';
import GraphicsPage from './GraphicsPage';
import InterfacePage from './InterfacePage';
import KeysPage from './KeysPage';
import SoundPage from './SoundPage';

const PAGES = [
  { id: 'sound', name: 'Sound', mark: 'horn', Page: SoundPage },
  { id: 'controls', name: 'Controls', mark: 'pad', Page: ControlsPage },
  { id: 'graphics', name: 'Graphics', mark: 'eye', Page: GraphicsPage },
  { id: 'interface', name: 'Interface', mark: 'palette', Page: InterfacePage },
  { id: 'keys', name: 'Keys', mark: 'key', Page: KeysPage },
] as const;

export default function OptionsStack() {
  const pop = useAppStore((s) => s.pop);
  useStackEscape(pop);
  const [open, setOpen] = useState<(typeof PAGES)[number]['id']>('sound');
  const { name, Page } = PAGES.find(({ id }) => id === open)!;
  return (
    <Sheet title="Options" tabs={<Tabs label="Options" tabs={PAGES} on={open} onPick={setOpen} />} page={name} onClose={pop}>
      <Page />
    </Sheet>
  );
}
