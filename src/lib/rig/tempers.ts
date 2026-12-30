// The elements that a blade can have in it, and the colour of each. How they are drawn: quenched.ts. What each does in a fight:
// game/crafting/elements.ts. How it lights what is round about: BLADE_LIGHTS in game/data/lights.ts.
export const ELEMENTS = ['flame', 'frost', 'lightning', 'venom', 'light', 'dark'] as const;
export type Element = (typeof ELEMENTS)[number];

export const ELEMENT_COLOURS: Readonly<Record<Element, string>> = {
  flame: '#ff3a1a', frost: '#9fdcff', lightning: '#4aa8ff', venom: '#4dff3a', light: '#fff3c8', dark: '#4b1a8c',
};
