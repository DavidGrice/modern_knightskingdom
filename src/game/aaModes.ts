// Requested 2026-07-31: real anti-aliasing options, orthogonal to the
// Performance/Balanced/Ultra quality tiers (graphicsProfiles.ts) — a player
// picks a quality preset AND an AA mode independently, same as this codebase
// already lets Shadows be independently toggled after a preset is chosen.
//
// WebGL has no equivalent of a desktop game's MSAA sample-count picker (no
// "2x/4x/8x/16x") — the browser decides hardware multisampling internally
// when `gl.antialias: true`, with zero application control over the sample
// count. These four modes are the real, honest alternative for a real-time
// WebGL game: two post-process shader techniques (cheap, well-suited to a
// moving camera) and one true supersample tier, deliberately capped at 2x —
// see PostProcessing.tsx's own header comment for why 4x/16x are not
// realistic options here (the cost is quadratic, and even 2x already means
// ~4x the pixel-shading work every frame).
export type AaMode = 'off' | 'fxaa' | 'smaa' | 'supersample2x';

interface AaModeInfo {
  id: AaMode;
  label: string;
  blurb: string;
}

export const AA_MODES: AaModeInfo[] = [
  { id: 'off', label: 'Off', blurb: 'Edges are not smoothed. The game runs fastest this way.' },
  { id: 'fxaa', label: 'FXAA', blurb: 'The quickest way to smooth edges. It softens small things a little.' },
  { id: 'smaa', label: 'SMAA', blurb: 'Smooth edges, and small things stay sharp, at about the same cost as FXAA. A good one to try first.' },
  { id: 'supersample2x', label: 'SSAA', blurb: 'Draws everything twice as fine: the cleanest edges, for about four times the work. For a strong graphics card.' },
];
