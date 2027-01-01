// Which of the pads that are connected the player holds. The browser lists them in the order it met them, and may leave a gap, or begin
// with something that is no pad at all (a wheel, a headset with buttons), so it is not simply the first.

/** how far a stick has to go before its pad counts as the one in hand */
const MOVED = 0.5;
const isInUse = (pad: Gamepad): boolean => pad.buttons.some(({ pressed }) => pressed) || (pad.mapping === 'standard' && pad.axes.slice(0, 4).some((by) => Math.abs(by) > MOVED));

/** (where in the browser's list the one is that was used last) */
let held = -1;

/** The pad that the player used last; before that, the first whose buttons the browser knows. Undefined without any. It is read anew
 *  each time, so one that is unplugged lets go of everything by itself. */
export function padInHand(): Gamepad | undefined {
  const pads = typeof navigator === 'undefined' ? [] : Array.from(navigator.getGamepads?.() ?? []);
  const now = pads[held];
  if (now && isInUse(now)) return now;
  const used = pads.findIndex((pad) => pad && isInUse(pad));
  if (used >= 0) held = used;
  return pads[held] ?? pads.find((pad) => pad?.mapping === 'standard') ?? pads.find((pad) => !!pad) ?? undefined;
}

/** the buttons of it that are down */
export const padButtonsDown = (): Set<number> => new Set((padInHand()?.buttons ?? []).flatMap(({ pressed }, i) => (pressed ? [i] : [])));
