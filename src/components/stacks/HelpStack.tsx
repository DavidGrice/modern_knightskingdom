'use client';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { codeLabel, movementLabel } from '@/game/data/keybinds';
import { resolveInputDevice, interactLabel, clickHoldLabel, blockLabel, type Bindings, type InputDevice } from '@/game/inputMode';
import Icon from '../ui/icons/Icon';
import type { MarkName } from '../ui/icons/marks';
import { Sheet } from '../ui/kit';
import { useStackEscape } from './useStackEscape';

interface Step {
  title: string;
  mark: MarkName;
  body: string;
}

/** F-10a · every key named here is the player's own binding (codeLabel of
 *  the keybind map), and the interact, gather and block controls are named
 *  for the device in hand (inputMode.ts) — 'hold E' to gather was wrong on a
 *  keyboard even before any rebind: gathering is a held left-click there. */
export function helpSteps(b: Bindings, device: InputDevice): Step[] {
  const k = (action: string) => codeLabel(b.keybinds[action]);
  const gather = device === 'keyboard' ? 'left-click' : clickHoldLabel(device, b);
  return [
    {
      title: 'Forge your hero',
      mark: 'palette',
      body: 'Pick Male or Female, a face and a body type, then recolor your gear with the palette swatches. Drag the preview to look them over, or toggle Standing/Running to see them move. Appearance never affects rank — that’s earned entirely through what you do in the world.',
    },
    {
      title: 'Find your bearings',
      mark: 'boot',
      body: `${movementLabel(b.keybinds)} walks, ${k('sprint')} sprints (it spends stamina, so pace yourself), ${k('jump')} jumps, and the mouse looks around once you click to lock the cursor (arrow keys work too). Open your Satchel (${k('inventory')}) and expand its Controls line any time for the full key list. Your name, rank and vigour sit top-left, the compass and clock top-right with the tracked quest beneath them, and the bottom band carries your resources, readied gear and the minimap.`,
    },
    {
      title: 'Gather',
      mark: 'pick',
      body: `Walk up to a tree, boulder, fishing spot or herb patch and hold ${gather} — a prompt and a filling progress bar show you’re on the right track. Trees give wood, boulders give stone (and sometimes iron once Mining is learned), the pond gives fish, and forest herb patches give herbs for alchemy.`,
    },
    {
      title: 'Craft',
      mark: 'hammer',
      body: `Press ${k('craft')} to open Crafting any time. Every recipe in the game is always listed — locked ones show a padlock and exactly what unlocks them (usually a quest). Simple items like planks are crafted by hand; tools and weapons need you standing near the right station (workbench, forge, campfire).`,
    },
    {
      title: 'Quests and the realm',
      mark: 'scroll',
      body: `Press ${k('quests')} for the Quest Log — a clear chain from "First Steps" to "Paladin’s Keep", each one unlocking a new skill or building. As you progress, King Leo, Queen Leonora and other court figures arrive in person; press ${interactLabel(device, b)} near them to talk, hear their voiced greeting, and pick up repeatable errands for extra rewards.`,
    },
    {
      title: 'Build your homestead',
      mark: 'keep',
      body: `Press ${k('build')} for the aerial Build View: pick a piece from the category tabs on the right, hold left-click to place it (green means valid, red means it isn’t), R rotates it, and right-click removes it for a partial refund. Start with a campfire and workbench — everything else grows from there.`,
    },
    {
      title: 'Gear up for combat',
      mark: 'shield',
      body: `Open your Satchel with ${k('inventory')} to see your equipped weapon and armor on a rotatable paperdoll. Craft a sword for real melee damage and a shield to block (${blockLabel(device, b)}); ${k('swapWeapon')} cycles between melee, crossbow and longbow once you own them. Skeletons rise at night, and raiders test your walls at any hour, most often after dark — a horn sounds first, and a defender posted on a watch tower hears them sooner. Outlaw bands gather strength in the far places of the realm and raid the oftener for it: beat their raids off and they weaken. Armor and a shut gate both help you survive it.`,
    },
  ];
}

export default function HelpStack() {
  const pop = useAppStore((s) => s.pop);
  useStackEscape(pop);
  const settings = useAppStore((s) => s.settings);
  const activeDevice = useGameStore((s) => s.activeInputDevice);
  return (
    <Sheet title="How to play" onClose={pop}>
      <p>Press <kbd className="ui-key">{codeLabel(settings.keybinds.help)}</kbd> any time in the game to come back here.</p>
      <ol className="door-steps">
        {helpSteps(settings, resolveInputDevice(settings.inputMode, activeDevice)).map(({ title, mark, body }) => (
          <li key={title}>
            <Icon name={mark} size="2.75rem" />
            <h2 className="ui-head">{title}</h2>
            <p>{body}</p>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
