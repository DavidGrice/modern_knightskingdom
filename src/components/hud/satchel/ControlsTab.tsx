'use client';
// What to press for what, on the device in hand, as the player has set it.
import { Line, Part } from '@/components/ui/kit';
import { GAMEPAD_ACTION_GROUPS, gamepadButtonLabel } from '@/game/data/gamepadInput';
import { codeLabel, KEYBIND_GROUPS } from '@/game/data/keybinds';
import { resolveInputDevice, type InputDevice } from '@/game/inputMode';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import Readable from '../shared/Readable';

type Group = { label: string; actions: { id: string; label: string; press: string }[] };

/** where each thing is on a touch screen: no words of its own stand on most of the buttons there */
const TOUCH: Group[] = [{
  label: 'On the screen',
  actions: [
    ['Walk', 'The stick at the left'], ['Look around', 'Draw a finger over the world'], ['Sprint', '»'], ['Jump', '⤒'], ['Dodge roll', '↻'], ['Interact, hold to gather', 'E'],
    ['Attack, draw a bow', 'The swords'], ['Block, aim', 'The shield'], ['Take a weapon in hand', 'Tap it at the lower edge'], ['Accept an offer', 'Tap it'],
    ['Map', 'Tap it at the top'], ['Satchel, build view, rest', 'Three buttons under what there is to do'], ['Mark enemies', 'The chevron, while there are any about'],
  ].map(([label, press]) => ({ id: label, label, press })),
}];

function groupsFor(device: InputDevice, { keybinds, gamepadButtons }: { keybinds: Record<string, string>; gamepadButtons: Record<string, number> }): Group[] {
  if (device === 'touch') return TOUCH;
  if (device === 'gamepad') {
    return [
      { label: 'Sticks', actions: [{ id: 'walk', label: 'Walk', press: 'Left stick or D-pad' }, { id: 'look', label: 'Look around', press: 'Right stick' }] },
      ...GAMEPAD_ACTION_GROUPS.map(({ label, actions }) => ({ label, actions: actions.map((action) => ({ ...action, press: gamepadButtonLabel(gamepadButtons[action.id]) })) })),
    ];
  }
  return [
    { label: 'Mouse', actions: [
      { id: 'look', label: 'Look around', press: 'Move it' }, { id: 'attack', label: 'Attack, draw a bow, gather', press: 'Left button' },
      { id: 'block', label: 'Block, aim', press: 'Right button' }, { id: 'marks', label: 'Mark enemies', press: 'Middle button' },
    ] },
    { label: 'Menu', actions: [{ id: 'menu', label: 'Go back, or pause', press: 'Esc' }] },
    ...KEYBIND_GROUPS.map(({ label, actions }) => ({ label, actions: actions.map((action) => ({ ...action, press: codeLabel(keybinds[action.id]) })) })),
  ];
}

export default function ControlsTab() {
  const settings = useAppStore((s) => s.settings), active = useGameStore((s) => s.activeInputDevice), device = resolveInputDevice(settings.inputMode, active);
  return (
    <>
      {device !== 'touch' && <p>You can change {device === 'gamepad' ? 'the buttons' : 'the keys'} in the options.</p>}
      <div className="sa-controls">
        {groupsFor(device, settings).map(({ label, actions }) => (
          <Part key={label} title={label}>
            <Readable name={label}><ul className="ui-list">{actions.map(({ id, label: name, press }) => <Line key={id} name={name} much={<kbd className="ui-key">{press}</kbd>} />)}</ul></Readable>
          </Part>
        ))}
      </div>
    </>
  );
}
