// The ways to play with one's fingers, one of which the player chooses (Options, Controls), and what the controls are called
// in each: the word that stands on a button is the word by which a prompt, a notice or the list of controls names it
// (inputMode.ts, controlLabel).

export const TOUCH_LAYOUTS = [
  { id: 'one', name: 'One button', blurb: 'One large button does what fits what is before you. The game helps you aim, and the view follows you.' },
  { id: 'two', name: 'Two thumbs', blurb: 'A button for each thing, and you aim yourself: the left thumb walks, the right one looks and fights.' },
  { id: 'tap', name: 'Tap to go', blurb: 'Tap where you want to go, what you want to use or whom you want to fight, and your knight does the rest.' },
] as const;

export type TouchLayout = (typeof TOUCH_LAYOUTS)[number]['id'];
export const DEFAULT_TOUCH_LAYOUT: TouchLayout = 'one';
export const isTouchLayout = (id: unknown): id is TouchLayout => TOUCH_LAYOUTS.some((layout) => layout.id === id);

/** what a player with that layout presses for an action; null: it has no control of its own there */
export function touchLabel(action: string, layout: TouchLayout): string | null {
  switch (action) {
    // (whoever goes by tapping has no such button on foot, but can always press what the prompt says)
    case 'interact': return layout === 'tap' ? 'the words on the screen' : 'Act';
    case 'attack': return layout === 'two' ? 'Strike' : 'Act';
    case 'block': return 'Guard';
    case 'jump': return 'Jump';
    case 'dodge': return layout === 'two' ? 'Roll' : 'Guard';
    case 'sprint': return 'the stick at its edge';
    default: return null;
  }
}
