/** Whether whoever plays has asked their device for less movement on its screen: what moves only to please then stands still. */
export const calm = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
