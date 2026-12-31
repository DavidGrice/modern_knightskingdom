'use client';
import { codeLabel } from '@/game/data/keybinds';
import { useAppStore } from '@/game/store/appStore';
import { percent } from '@/lib/math';
import { SKINS } from '@/skins/rows';
import { Part, Seg, Setting, Switch } from '../../ui/kit';
import StyleShelf from './StyleShelf';

const OPEN = SKINS.filter(({ open }) => open), TO_COME = SKINS.filter(({ open }) => !open);
const SIZES = [.85, 1, 1.25, 1.5].map((size) => ({ id: size, name: percent(size) }));
const REACHES = [{ id: 'near', name: 'Near' }, { id: 'far', name: 'Far' }] as const;

export default function InterfacePage() {
  const { wordSize, strongContrast, mapTurns, mapReach, colorblindMode, keybinds } = useAppStore((s) => s.settings);
  const set = useAppStore((s) => s.updateSettings);
  return (
    <>
      <Part title="Style"><StyleShelf styles={OPEN} /></Part>
      <Part title="Styles to come">
        <p className="ui-note">
          Press one to see the front door in it. You can keep it once the windows of the game are painted in it as well; until
          then, pick one from above to go back.
        </p>
        <StyleShelf styles={TO_COME} />
      </Part>
      <Part title="Words">
        <Setting name="Size" hint="On a small screen they grow only as far as there is room.">
          <Seg options={SIZES} value={wordSize} onPick={(size) => set({ wordSize: size })} />
        </Setting>
        <Setting name="Stronger contrast" hint="Plain grounds behind the words, in every style.">
          <Switch on={strongContrast} onChange={(on) => set({ strongContrast: on })} />
        </Setting>
        <p className="ui-note">Both show at the front door for now. The windows of the game follow, one after another.</p>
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
