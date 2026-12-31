'use client';
import { codeLabel } from '@/game/data/keybinds';
import { useAppStore } from '@/game/store/appStore';
import { percent } from '@/lib/math';
import { Part, Seg, Setting, Switch } from '../../ui/kit';
import StyleShelf from './StyleShelf';

const SIZES = [.85, 1, 1.25, 1.5].map((size) => ({ id: size, name: percent(size) }));
const REACHES = [{ id: 'near', name: 'Near' }, { id: 'far', name: 'Far' }] as const;

export default function InterfacePage() {
  const { wordSize, strongContrast, mapTurns, mapReach, colorblindMode, keybinds } = useAppStore((s) => s.settings);
  const set = useAppStore((s) => s.updateSettings);
  return (
    <>
      <Part title="Style"><StyleShelf /></Part>
      <Part title="Words">
        <Setting name="Size" hint="On a small screen they grow only as far as there is room.">
          <Seg options={SIZES} value={wordSize} onPick={(size) => set({ wordSize: size })} />
        </Setting>
        <Setting name="Stronger contrast" hint="Plain grounds behind the words, in every style.">
          <Switch on={strongContrast} onChange={(on) => set({ strongContrast: on })} />
        </Setting>
      </Part>
      <Part title="Round map">
        <Setting name="Turns with you" hint="Off, it has north at the top.">
          <Switch on={mapTurns} onChange={(on) => set({ mapTurns: on })} />
        </Setting>
        <Setting name="How far it shows" hint={<>All of the land is on the large map: press <kbd className="ui-key">{codeLabel(keybinds.minimap)}</kbd> in the game.</>}>
          <Seg options={REACHES} value={mapReach} onPick={(reach) => set({ mapReach: reach })} />
        </Setting>
      </Part>
      <Part title="Marked enemies">
        <Setting name="Color-blind friendly" hint="The light around them comes in colors that can be told apart without red and green. On the map each kind of sign has a shape of its own.">
          <Switch on={colorblindMode} onChange={(on) => set({ colorblindMode: on })} />
        </Setting>
      </Part>
    </>
  );
}
