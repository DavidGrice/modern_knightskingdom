'use client';
import { useEffect, useState } from 'react';
import { DEFAULT_GAMEPAD_BUTTONS, GAMEPAD_ACTION_GROUPS, gamepadButtonLabel } from '@/game/data/gamepadInput';
import { codeLabel, DEFAULT_KEYBINDS, holdRebindListening, KEYBIND_GROUPS, keybindConflicts } from '@/game/data/keybinds';
import { useAppStore } from '@/game/store/appStore';
import { ask, Button, KeyCap, Part, Seg, Setting } from '../../ui/kit';
import { nextButton, nextKey, type Next } from './next';

const DEVICES = [{ id: 'keyboard', name: 'Keyboard' }, { id: 'gamepad', name: 'Gamepad' }] as const;

type Bound = Record<string, string | number>;
const differ = (now: Bound, usual: Bound) => Object.keys(usual).some((action) => now[action] !== usual[action]);

export default function KeysPage() {
  const [device, setDevice] = useState<(typeof DEVICES)[number]['id']>('keyboard');
  const { keybinds, gamepadButtons } = useAppStore((s) => s.settings);
  const { setKeybind, resetKeybinds, setGamepadButton, resetGamepadButtons } = useAppStore.getState();
  const keys = device === 'keyboard', what = keys ? 'keys' : 'buttons';
  const reset = async () => {
    const yes = await ask({ title: `The usual ${what} again?`, words: `All ${what} go back to what they were when the game was new.`, yes: 'Put them back' });
    if (yes) (keys ? resetKeybinds : resetGamepadButtons)();
  };
  return (
    <>
      <div className="opt-device">
        <Seg label="Device" options={DEVICES} value={device} onPick={setDevice} />
        <Button onClick={reset} disabled={keys ? !differ(keybinds, DEFAULT_KEYBINDS) : !differ(gamepadButtons, DEFAULT_GAMEPAD_BUTTONS)}>
          Reset {what}
        </Button>
      </div>
      {keys ? (
        <Actions
          groups={KEYBIND_GROUPS}
          say={(action) => codeLabel(keybinds[action])}
          others={(action) => keybindConflicts(keybinds, action)}
          wait="Press a key"
          next={nextKey}
          onSet={setKeybind}
        />
      ) : (
        <>
          <p className="ui-note">The left stick and the d-pad walk, and the right stick looks: these stay as they are.</p>
          <Actions
            groups={GAMEPAD_ACTION_GROUPS}
            say={(action) => gamepadButtonLabel(gamepadButtons[action])}
            wait="Press a button"
            next={nextButton}
            onSet={setGamepadButton}
          />
        </>
      )}
    </>
  );
}

/** What can be done, in groups, and what with: pressed, a key waits for the one to take its place. One waits at a time. */
function Actions<Action extends string, T>({ groups, say, others, wait, next, onSet }: {
  groups: readonly { label: string; actions: readonly { id: Action; label: string }[] }[];
  say: (action: Action) => string;
  /** the names of other actions that are done with the same one, where that gets in the way */
  others?: (action: Action) => string[];
  wait: string;
  next: Next<T>;
  onSet: (action: Action, it: T) => void;
}) {
  const [changing, setChanging] = useState<Action | null>(null);
  useEffect(() => {
    if (!changing) return;
    const release = holdRebindListening(); // (nobody else takes what is pressed for their own)
    const stop = next((it) => {
      if (it !== null) onSet(changing, it);
      setChanging(null);
    });
    return () => { stop(); release(); };
  }, [changing, next, onSet]);
  return (
    <div className="opt-keys">
      {groups.map(({ label, actions }) => (
        <Part key={label} title={label}>
          {actions.map(({ id, label: name }) => {
            const waits = id === changing, same = others?.(id) ?? [];
            return (
              <Setting key={id} name={name} hint={same.length > 0 && `Also ${same.join(', ')}`}>
                <KeyCap on={waits} onPress={() => setChanging(waits ? null : id)}>{waits ? wait : say(id)}</KeyCap>
              </Setting>
            );
          })}
        </Part>
      ))}
    </div>
  );
}
