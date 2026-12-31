'use client';
import { useAppStore } from '@/game/store/appStore';
import { TOUCH_LAYOUTS } from '@/game/touch/layouts';
import { Seg, Setting, Slider, Switch } from '../../ui/kit';

const DEVICES = [
  { id: 'auto', name: 'Automatic' }, { id: 'keyboard', name: 'Keys' }, { id: 'gamepad', name: 'Gamepad' }, { id: 'touch', name: 'Touch' },
] as const;

export default function ControlsPage() {
  const { mouseSensitivity, invertY, inputMode, touchLayout, dayLengthMin } = useAppStore((s) => s.settings);
  const set = useAppStore((s) => s.updateSettings);
  return (
    <>
      <Setting name="Mouse sensitivity" hint="How far the view turns with the mouse, or with a finger.">
        <Slider value={mouseSensitivity} min={.1} max={1.5} step={.05} say={(v) => v.toFixed(2)} onChange={(v) => set({ mouseSensitivity: v })} />
      </Setting>
      <Setting name="Up and down the other way round" hint="As in a plane: pull back to look up.">
        <Switch on={invertY} onChange={(on) => set({ invertY: on })} />
      </Setting>
      <Setting
        name="What prompts name"
        hint="Automatic goes by what you used last. Touch also puts a stick and buttons on the screen; Keys and Gamepad take them away where there is a mouse."
      >
        <Seg options={DEVICES} value={inputMode} onPick={(device) => set({ inputMode: device })} />
      </Setting>
      <Setting name="Playing with your fingers" hint={TOUCH_LAYOUTS.find(({ id }) => id === touchLayout)?.blurb}>
        <Seg options={TOUCH_LAYOUTS} value={touchLayout} onPick={(layout) => set({ touchLayout: layout })} />
      </Setting>
      <Setting name="Length of a day" hint="In minutes, with its night.">
        <Slider value={dayLengthMin} min={4} max={30} step={1} say={(v) => `${v} min`} onChange={(v) => set({ dayLengthMin: v })} />
      </Setting>
    </>
  );
}
