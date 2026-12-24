import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { nameControls, resolveInputDevice } from '@/game/inputMode';

/** fills in the controls that words name in braces (inputMode.ts's nameControls), as the player has them now */
export function useControlNames(): (text: string) => string {
  const settings = useAppStore((s) => s.settings);
  const active = useGameStore((s) => s.activeInputDevice);
  const device = resolveInputDevice(settings.inputMode, active);
  return (text) => nameControls(text, device, settings);
}
