import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { nameControls, resolveInputDevice, type InputDevice } from '@/game/inputMode';

/** what the player has in hand just now, or has said that they have */
export function useDevice(): InputDevice {
  const mode = useAppStore((s) => s.settings.inputMode), active = useGameStore((s) => s.activeInputDevice);
  return resolveInputDevice(mode, active);
}

/** fills in the controls that words name in braces (inputMode.ts's nameControls), as the player has them now */
export function useControlNames(): (text: string) => string {
  const settings = useAppStore((s) => s.settings), device = useDevice();
  return (text) => nameControls(text, device, settings);
}
