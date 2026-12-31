'use client';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { codeLabel, movementLabel } from '@/game/data/keybinds';
import { controlLabel, resolveInputDevice, type Bindings, type InputDevice } from '@/game/inputMode';
import { DEFAULT_TOUCH_LAYOUT } from '@/game/touch/layouts';
import type { MarkName } from '@/lib/marks';
import Icon from '../ui/icons/Icon';
import { Sheet } from '../ui/kit';
import { useStackEscape } from './useStackEscape';

interface Step {
  title: string;
  mark: MarkName;
  body: string;
}

/** How the game is played, told for the device in hand: every key and button named here is the player's own (controlLabel),
 *  and what has a control on one device alone is told only there. */
export function helpSteps(b: Bindings, device: InputDevice): Step[] {
  const on = (action: string) => controlLabel(action, device, b);
  const keys = device === 'keyboard', touch = device === 'touch';
  const strike = keys ? 'left-click' : on('attack'), guard = keys ? 'right-click, held' : on('block');
  // (a pad has no button for the build view: it is opened with its key)
  const build = touch ? 'Tap the hammer' : `Press ${on('build')}${keys ? '' : ' on the keyboard'}`;
  const layout = b.touchLayout ?? DEFAULT_TOUCH_LAYOUT;
  const window = (tab: string, action: string) => (touch ? `Tap the satchel and then ${tab}` : `Press ${on(action)}`);
  return [
    {
      title: 'Make your knight',
      mark: 'palette',
      body: 'Pick a face, a crest and the colors they wear, then the trade they grew up with, which stays with them for life. Drag them round to see them from every side, or let them walk. Looks never give anybody rank: that is earned by what you do in the realm.',
    },
    {
      title: 'Find your bearings',
      mark: 'boot',
      body: touch
        ? `${{
          one: 'The stick under your left thumb walks; push it past its edge and you run, which takes stamina. Draw a finger over the world to look around. The large button under your right thumb, Act, does what fits what is before you: it strikes, chops, talks or opens. Tap a foe or a thing, and Act is for that one. Jump jumps, and Guard holds your shield up.',
          two: 'The stick under your left thumb walks; push it past its edge and you run, which takes stamina. Draw a finger over the world to look around, or go on drawing one that holds a button. Under your right thumb are Act, to talk, open and gather, Strike, Guard, Jump and Roll.',
          tap: 'Tap where you want to go, and your knight finds the way. Tap a thing to use it, somebody to talk to them, or a foe to fight him until he is down; a tap anywhere else calls you off. Draw a finger over the world to look around. While enemies are near you have a button, Guard, to hold your shield up. In the saddle, in a house and up on a wall you have a stick and a button instead.',
        }[layout]} You choose how you play with your fingers in the options, under Controls. At the top stand your portrait with your vigour and your stamina, the map, and between them what is going on. Tap the map to see all of the land at once. Under them you find what you carry, what there is to do, and three buttons: the satchel, the build view, and a rest.`
        : `${keys
          ? `${movementLabel(b.keybinds)} walks, ${on('sprint')} sprints (which takes stamina), ${on('jump')} jumps, and once you click into the world the mouse looks around.`
          : `The left stick walks, the right one looks around, ${on('sprint')} sprints (which takes stamina) and ${on('jump')} jumps.`
        } Your portrait stands at the bottom left, with your vigour, your stamina and what you carry; your weapons in the middle of the lower edge; and at the bottom right the map, the compass and the hour. ${keys
          ? `${on('minimap')} opens a large map of all the land.`
          : `A large map of all the land is in the row of windows, with the satchel (${on('inventory')}).`
        } What there is to do is told at the top right, and under it what has just happened. The satchel${keys ? ` (${on('inventory')})` : ''} lists every ${keys ? 'key' : 'button'} under Controls.`,
    },
    {
      title: 'Gather',
      mark: 'pick',
      body: `${touch && layout === 'tap' ? 'Tap a tree, a boulder, a fishing spot or a herb patch, and your knight goes and works at it' : `Walk up to a tree, a boulder, a fishing spot or a herb patch and hold ${keys ? 'left-click' : on('interact')}`}: the ring that closes shows how far you are. Trees give wood, boulders stone (and iron, once you have learned Mining), the pond fish, and the herb patches in the woods herbs for draughts.`,
    },
    {
      title: 'Craft',
      mark: 'hammer',
      body: `${window('Crafting', 'craft')} to see everything that can be made. What is still locked says what opens it, which is usually a quest. Planks and the like are made by hand, tools and weapons at a workbench, a forge or a campfire that stands near you. Use a forge itself, and you choose the metal of a weapon, its grip and the jewels in it.`,
    },
    {
      title: 'Quests and the realm',
      mark: 'scroll',
      body: `${window('Quests', 'quests')} for the Quest Log. One chain of quests leads from “First Steps” to “Paladin’s Keep”, and each of them teaches you a skill or opens a new building. King Leo, Queen Leonora and others of the court come to see you on the way: ${touch && layout === 'tap' ? 'tap them' : `press ${on('interact')} near them`} to talk, for they may have an errand for you. What a place offers you, a land to claim or a trial, is told above your weapons: ${touch ? 'tap it' : `hold ${on('accept')}`} to take it up.`,
    },
    {
      title: 'Lay your shield',
      mark: 'star',
      body: `Whatever you do, you get better at it, and each level of a skill, up to its twelfth, brings you a plate in its color. ${window('Abilities', 'skills')} to lay them on your shield. Plates of one color that lie side by side make a field, and the larger it is, the more of that skill's talents it wakes. No plate lies for good: move them whenever you like, or let the shield lay itself. Every level also brings ten loose stones, and with them you fill the pictures of your great hall. A stone stays where you pour it once you close the window, and each part of a picture that has its last stone helps you or your people.`,
    },
    {
      title: 'Build your homestead',
      mark: 'keep',
      body: `${build} for the build view, the land seen from above. Choose a piece on the right, ${touch ? 'tap where it is to stand and press the button that builds it' : 'point where it is to stand and hold left-click'}: what shows green will stand, what shows red will not.${touch ? ' Two fingers move, turn and zoom the view.' : ' R turns it, and a right-click takes a piece away again for a part of what it cost.'} Begin with a campfire and a workbench; everything else grows from there.`,
    },
    {
      title: 'Gear up for combat',
      mark: 'shield',
      body: `Your satchel${touch ? '' : ` (${on('inventory')})`} shows what you hold and wear. Make a sword to strike with (${touch && layout === 'tap' ? 'tap your foe' : strike}) and a shield to block with (${guard}).${touch && layout !== 'two' ? ' Press Guard as you walk, and you roll out of the way.' : ''} ${touch ? 'Tap a weapon at the lower edge to take it in hand.'
        : keys ? `${['sword', 'halberd', 'spear', 'crossbow'].map(on).join(', ')} and ${on('longbow')} take your weapons in hand, and ${on('swapWeapon')} the next one.`
        : `${on('swapWeapon')} takes the next weapon in hand.`
      } Skeletons rise at night. Raiders may come at any hour, most often after dark: a horn sounds first, and sooner if a defender stands watch on a tower. Bands of outlaws gather strength in the far places of the realm, and the stronger they are the more often they raid; beat them off and they weaken. Armor and a shut gate both help.`,
    },
    {
      title: 'Lead your side',
      mark: 'marked',
      body: `${touch ? 'While there are enemies about, the button with the chevron marks' : `Press ${on('mark')}${keys ? ' or the middle mouse button' : ' on the keyboard'} to mark`} those you can see. For a while each of them shines through hills and walls, and your side knows where they are: your defenders, your companion and your siege engines go for them first, and before all others for the one you looked at.${keys ? ` How your defenders fight is what you order: hold ${on('tactics')} and point at one of the orders with the mouse.` : touch ? ' How your defenders fight is what you order, with the button that has a flag.' : ''}`,
    },
  ];
}

export default function HelpStack() {
  const pop = useAppStore((s) => s.pop);
  useStackEscape(pop);
  const settings = useAppStore((s) => s.settings);
  const device = resolveInputDevice(settings.inputMode, useGameStore((s) => s.activeInputDevice));
  return (
    <Sheet title="How to play" onClose={pop}>
      {device === 'touch' ? <p>You find this again under “How to play” when you rest a while.</p> : <p>Press <kbd className="ui-key">{codeLabel(settings.keybinds.help)}</kbd> any time in the game to come back here.</p>}
      <ol className="door-steps">
        {helpSteps(settings, device).map(({ title, mark, body }) => (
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
