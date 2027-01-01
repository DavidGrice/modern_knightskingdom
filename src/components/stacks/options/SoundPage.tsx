'use client';
import { useAppStore } from '@/game/store/appStore';
import { percent } from '@/lib/math';
import { Setting, Slider, Switch } from '../../ui/kit';

const LOUD = { min: 0, max: 1, step: .05, say: percent };

export default function SoundPage() {
  const { masterVolume, sfxVolume, musicVolume, scoreVolume, muteBarks } = useAppStore((s) => s.settings);
  const set = useAppStore((s) => s.updateSettings);
  return (
    <>
      <Setting name="All sounds">
        <Slider {...LOUD} value={masterVolume} onChange={(volume) => set({ masterVolume: volume })} />
      </Setting>
      <Setting name="Music" hint="It changes with where you are and what goes on.">
        <Slider {...LOUD} value={scoreVolume} onChange={(volume) => set({ scoreVolume: volume })} />
      </Setting>
      <Setting name="Effects" hint="Blades, hammers, hooves and fire.">
        <Slider {...LOUD} value={sfxVolume} onChange={(volume) => set({ sfxVolume: volume })} />
      </Setting>
      <Setting name="Surroundings" hint="Birds, owls, wind and rain.">
        <Slider {...LOUD} value={musicVolume} onChange={(volume) => set({ musicVolume: volume })} />
      </Setting>
      <Setting name="Voices in passing" hint="Greetings and shouts. Whoever you talk to speaks all the same.">
        <Switch on={!muteBarks} onChange={(on) => set({ muteBarks: !on })} />
      </Setting>
    </>
  );
}
