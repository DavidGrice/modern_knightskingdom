'use client';
import { AA_MODES } from '@/game/aaModes';
import { FIRELIGHTS } from '@/game/firelight';
import { GRAPHICS_PROFILES, GRAPHICS_QUALITY_LIST, VIEW_DISTANCE } from '@/game/graphicsProfiles';
import { useAppStore, type GraphicsQuality } from '@/game/store/appStore';
import { percent } from '@/lib/math';
import { Seg, Setting, Slider, Switch } from '../../ui/kit';

const QUALITIES = GRAPHICS_QUALITY_LIST.map(({ id, label }) => ({ id, name: label }));
const SMOOTHINGS = AA_MODES.map(({ id, label }) => ({ id, name: label }));
const FIRES = FIRELIGHTS.map(({ id, label }) => ({ id, name: label }));
const SHARPNESS = [{ id: 1, name: 'Off' }, ...[2, 4, 8, 16].map((times) => ({ id: times, name: `${times}×` }))];

export default function GraphicsPage() {
  const { graphicsQuality, fov, viewDistance, shadows, firelight, aaMode, anisotropy, showFps } = useAppStore((s) => s.settings);
  const set = useAppStore((s) => s.updateSettings);
  const smoothing = AA_MODES.find(({ id }) => id === aaMode)!;
  /** a quality brings its own shadows and view with it; they can be changed again after */
  const pickQuality = (quality: GraphicsQuality) => {
    const { shadowsDefault, viewDistanceDefault } = GRAPHICS_PROFILES[quality];
    set({ graphicsQuality: quality, shadows: shadowsDefault, viewDistance: viewDistanceDefault });
  };
  return (
    <>
      <Setting name="Quality" hint={GRAPHICS_PROFILES[graphicsQuality].blurb}>
        <Seg options={QUALITIES} value={graphicsQuality} onPick={pickQuality} />
      </Setting>
      <Setting name="Field of view" hint="How much you see at once.">
        <Slider value={fov} min={60} max={100} step={1} say={(v) => `${v}°`} onChange={(v) => set({ fov: v })} />
      </Setting>
      <Setting name="View distance" hint="How far you see before the haze.">
        <Slider value={viewDistance} {...VIEW_DISTANCE} step={.05} say={percent} onChange={(v) => set({ viewDistance: v })} />
      </Setting>
      <Setting name="Shadows">
        <Switch on={shadows} onChange={(on) => set({ shadows: on })} />
      </Setting>
      <Setting name="Firelight" hint={firelight === 'full' && !shadows ? 'Fires throw shadows only while Shadows are on.' : FIRELIGHTS.find(({ id }) => id === firelight)!.blurb}>
        <Seg options={FIRES} value={firelight} onPick={(much) => set({ firelight: much })} />
      </Setting>
      <Setting
        name="Smooth edges"
        hint={aaMode === 'supersample2x' && graphicsQuality === 'performance' ? `${smoothing.blurb} That is a lot beside Performance: if the game stutters, try another one.` : smoothing.blurb}
      >
        <Seg options={SMOOTHINGS} value={aaMode} onPick={(mode) => set({ aaMode: mode })} />
      </Setting>
      <Setting name="Sharp at a slant" hint="Ground and walls that you look along (anisotropic filtering).">
        <Seg options={SHARPNESS} value={anisotropy} onPick={(times) => set({ anisotropy: times })} />
      </Setting>
      <Setting name="Count the frames" hint="How many pictures a second, in the corner of the screen.">
        <Switch on={showFps} onChange={(on) => set({ showFps: on })} />
      </Setting>
    </>
  );
}
