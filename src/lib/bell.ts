// The bell of a chapel. The original has none among its sounds, so this one is reckoned: the tones that a bell of bronze has, each
// dying away at its own pace, struck a few times.

/** its tones, each by how many times as high as its strike note, how loud, and how long until it has all but died away (seconds) */
const TONES = [[0.5, 0.5, 5], [1, 0.6, 3.2], [1.19, 0.45, 2.6], [1.5, 0.25, 2], [2, 0.5, 1.8], [2.51, 0.2, 1.1], [3.01, 0.15, 0.8], [4.17, 0.1, 0.45]] as const;
/** the strike note (hertz), how many strokes, so many seconds apart, and how long all of it is */
const NOTE = 392, STROKES = 5, APART = 1.9;
export const BELL_LASTS = (STROKES - 1) * APART + 5;
/** it begins softly for this long, or it would click (seconds) */
const SOFT = 0.004;

/** The sound of it, `rate` samples a second, none louder than 1. */
export function bellWave(rate: number): Float32Array<ArrayBuffer> {
  const wave = new Float32Array(Math.ceil(BELL_LASTS * rate));
  for (let stroke = 0; stroke < STROKES; stroke++) {
    const from = Math.round(stroke * APART * rate);
    for (const [times, loud, lasts] of TONES) {
      const turn = (2 * Math.PI * NOTE * times) / rate, fades = Math.exp(-6 / (lasts * rate));
      for (let i = 0, level = loud; from + i < wave.length && level > 1e-4; i++, level *= fades) {
        wave[from + i] += level * Math.min(1, i / (SOFT * rate)) * Math.sin(turn * i);
      }
    }
  }
  const most = wave.reduce((so, v) => Math.max(so, Math.abs(v)), 0);
  return wave.map((v) => v / most);
}
