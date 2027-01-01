'use client';
import { create } from 'zustand';
import type { ScreenName } from '../types';
import { DEFAULT_KEYBINDS, mergeStoredKeybinds } from '../data/keybinds';
import { DEFAULT_GAMEPAD_BUTTONS, type GamepadAction } from '../data/gamepadInput';
import { suggestGraphicsQuality } from '../deviceProfile';
import type { AaMode } from '../aaModes';
import type { Firelight } from '../firelight';
import type { InputDevice } from '../inputMode';
import { DEFAULT_TOUCH_LAYOUT, isTouchLayout, type TouchLayout } from '../touch/layouts';
import { exposeDebug } from '@/lib/debugHooks';
import { DEFAULT_SKIN, isSkin, type SkinId } from '@/skins/rows';

interface SessionUser {
  id: string;
  username: string;
}

// Requested 2026-07-31: a real Performance <-> Ultra spectrum (see
// graphicsProfiles.ts for what each tier actually controls), replacing the
// old low/medium/high tiers that only ever scaled Canvas `dpr`.
export type GraphicsQuality = 'performance' | 'balanced' | 'ultra';
/** how far the round map shows (atlas/atlas.ts) */
export type MapReach = 'near' | 'far';

interface Settings {
  masterVolume: number;
  /** the "Surroundings": birds, wind, rain and fires. (It was named before there was any music, and is saved by that name.) */
  musicVolume: number;
  /** the music (lib/music.ts) */
  scoreVolume: number;
  sfxVolume: number;
  /** G-09 · silences the ambient barks — greetings, the court's random and collision lines, the raiders' and the
   *  defenders' voices, Cedric's taunts — but never a lore line the player asks for in dialogue (lib/audio.ts) */
  muteBarks: boolean;
  mouseSensitivity: number;
  invertY: boolean;
  fov: number;
  shadows: boolean;
  /** how much light fires, torches and whatever else shines may throw (game/firelight.ts) */
  firelight: Firelight;
  showFps: boolean;
  dayLengthMin: number;
  graphicsQuality: GraphicsQuality;
  /** Requested 2026-07-31: real anti-aliasing, orthogonal to the quality
   *  preset — see aaModes.ts and PostProcessing.tsx. */
  aaMode: AaMode;
  /** 1/2/4/8/16 — capped against the real device's own max at the point it's
   *  applied (HomeMeadowWater.tsx/SiteAssembly.tsx), so a value beyond hardware
   *  support harmlessly clamps rather than erroring. */
  anisotropy: number;
  /** how many times as far as usual the player sees: the haze (env.ts) and the shadows (DayNight.tsx) reach that far */
  viewDistance: number;
  colorblindMode: boolean;
  /** whether the round map is turned as the player looks, or has north at the top */
  mapTurns: boolean;
  mapReach: MapReach;
  /** the style of the interface (src/skins/) */
  uiTheme: SkinId;
  /** how large its words are, and all that is measured by them: 1 is as usual */
  wordSize: number;
  /** its words in one strong colour on one plain ground, whatever the style (skins/contrast.css): until it has been set
   *  here, as the player's system asks for it */
  strongContrast: boolean;
  /** which key does what (data/keybinds.ts), and which button of a pad (data/gamepadInput.ts) */
  keybinds: Record<string, string>;
  gamepadButtons: Record<string, number>;
  /** Wave 15: which device's prompt text/glyphs the HUD should show.
   *  'auto' (default) follows whichever device actually produced the last
   *  real input event (game/inputMode.ts's live, NOT persisted, tracker) —
   *  this field only exists for a player who wants to pin it manually (e.g.
   *  a gamepad plugged in but mostly used for combat while they still read
   *  keyboard prompts). Same persistence convention as every field above. */
  inputMode: 'auto' | InputDevice;
  /** how one plays with one's fingers (game/touch/layouts.ts) */
  touchLayout: TouchLayout;
}

const DEFAULT_SETTINGS: Settings = {
  masterVolume: 0.8,
  musicVolume: 0.5,
  scoreVolume: 0.5,
  sfxVolume: 0.9,
  muteBarks: false,
  mouseSensitivity: 0.5,
  invertY: false,
  fov: 75,
  shadows: true,
  firelight: 'full',
  showFps: false,
  dayLengthMin: 12,
  // 'balanced' is deliberately calibrated to match the game's live behavior
  // before the 2026-07-31 quality-tier pass (see graphicsProfiles.ts) — a
  // safe, no-regression anchor for the vast majority of returning players,
  // who are about to be migrated onto it from the old default (see
  // loadSettings()'s legacy remap below).
  graphicsQuality: 'balanced',
  // 'off' — a genuinely optional upgrade. Must not change any existing
  // player's rendering or frame rate the moment this ships.
  aaMode: 'off',
  // matches the most common hardcoded value already in use (the home meadow) —
  // no visible change for anyone until they actually open this setting
  anisotropy: 8,
  viewDistance: 1,
  colorblindMode: false,
  mapTurns: true,
  mapReach: 'near',
  uiTheme: DEFAULT_SKIN,
  wordSize: 1,
  strongContrast: false,
  keybinds: DEFAULT_KEYBINDS,
  gamepadButtons: DEFAULT_GAMEPAD_BUTTONS,
  inputMode: 'auto',
  touchLayout: DEFAULT_TOUCH_LAYOUT,
};

// Requested 2026-07-31: the old low/medium/high tiers are gone (see
// GraphicsQuality above) — an existing save's `graphicsQuality` string needs
// remapping onto the new names rather than surfacing as an invalid value.
// `high -> 'balanced'`, deliberately NOT 'ultra': 'high' was also the OLD
// default, so nearly every returning player's save carries it whether or not
// they ever touched the setting — auto-upgrading everyone into a strictly
// heavier tier on their next launch would be exactly the kind of silent
// override a returning player didn't ask for, and 'balanced' is calibrated
// to match their actual live behavior before this pass anyway, so the remap
// is a real no-op for the common case.
const LEGACY_QUALITY_MAP: Record<string, GraphicsQuality> = {
  low: 'performance',
  medium: 'balanced',
  high: 'balanced',
};
function migrateGraphicsQuality(v: unknown): GraphicsQuality | undefined {
  if (typeof v !== 'string') return undefined;
  if (v === 'performance' || v === 'balanced' || v === 'ultra') return undefined;
  return LEGACY_QUALITY_MAP[v];
}

function loadSettings(): Settings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  const raw = localStorage.getItem('kk_settings');
  // genuinely no save at all yet — the ONLY time a device-capability
  // suggestion is allowed to pick the default; never re-suggested on a later
  // load, never overrides anything a returning player already has saved
  const freshInstall = raw === null;
  const begun: Settings = {
    ...DEFAULT_SETTINGS,
    ...(freshInstall ? { graphicsQuality: suggestGraphicsQuality() } : {}),
    strongContrast: window.matchMedia?.('(prefers-contrast: more)').matches === true, // (as in skins/early.ts)
  };
  try {
    // (what was a setting once, and is none any more, is left behind)
    const saved: Partial<Settings> = Object.fromEntries(Object.entries(JSON.parse(raw || '{}')).filter(([name]) => name in DEFAULT_SETTINGS));
    const migrated = migrateGraphicsQuality(saved.graphicsQuality);
    // merge keybinds by action so a save from before a new action existed
    // (or before rebinding shipped at all) still has every key bound — and
    // the shipped KeyG collision split (keybinds.ts's mergeStoredKeybinds)
    return {
      ...begun,
      ...saved,
      ...(migrated ? { graphicsQuality: migrated } : {}),
      ...(isSkin(saved.uiTheme) ? {} : { uiTheme: DEFAULT_SKIN }),
      ...(isTouchLayout(saved.touchLayout) ? {} : { touchLayout: DEFAULT_TOUCH_LAYOUT }),
      keybinds: mergeStoredKeybinds(saved.keybinds),
      // same merge-by-action reasoning as keybinds above — a save from
      // before gamepad rebinding shipped (or before a given action existed)
      // still has every button bound
      gamepadButtons: { ...DEFAULT_GAMEPAD_BUTTONS, ...(saved.gamepadButtons ?? {}) },
    };
  } catch {
    return begun;
  }
}

interface AppState {
  /** Navigation is a stack of screens: push to open, pop to go back. */
  screens: ScreenName[];
  user: SessionUser | null;
  guest: boolean;
  hasSave: boolean;
  settings: Settings;

  push: (s: ScreenName) => void;
  pop: () => void;
  resetTo: (s: ScreenName) => void;
  setUser: (u: SessionUser | null, hasSave?: boolean) => void;
  setGuest: (g: boolean) => void;
  setHasSave: (v: boolean) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  setKeybind: (action: string, code: string) => void;
  resetKeybinds: () => void;
  setGamepadButton: (action: GamepadAction, index: number) => void;
  resetGamepadButtons: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  screens: ['auth'],
  user: null,
  guest: false,
  hasSave: false,
  settings: loadSettings(),

  push: (s) => set({ screens: [...get().screens, s] }),
  pop: () => {
    const st = get().screens;
    if (st.length > 1) set({ screens: st.slice(0, -1) });
  },
  resetTo: (s) => set({ screens: [s] }),
  setUser: (user, hasSave = false) => set({ user, hasSave, guest: false }),
  setGuest: (guest) => set({ guest }),
  setHasSave: (hasSave) => set({ hasSave }),
  updateSettings: (patch) => {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    try {
      localStorage.setItem('kk_settings', JSON.stringify(settings));
    } catch {}
  },
  setKeybind: (action, code) => {
    get().updateSettings({ keybinds: { ...get().settings.keybinds, [action]: code } });
  },
  resetKeybinds: () => get().updateSettings({ keybinds: { ...DEFAULT_KEYBINDS } }),
  setGamepadButton: (action, index) => {
    get().updateSettings({ gamepadButtons: { ...get().settings.gamepadButtons, [action]: index } });
  },
  resetGamepadButtons: () => get().updateSettings({ gamepadButtons: { ...DEFAULT_GAMEPAD_BUTTONS } }),
}));

export const currentScreen = (s: AppState) => s.screens[s.screens.length - 1];

exposeDebug('__kkapp', useAppStore);
