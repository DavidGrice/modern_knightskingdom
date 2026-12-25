import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSkin } from './load';
import type { SkinId } from './rows';

// Each style is fetched once, so each test wears one of its own.
const { folder } = vi.hoisted(() => ({ folder: (face: string) => ({ default: { faces: [face, `700 ${face}`] } }) }));
vi.mock('./glass', () => folder('Glass'));
vi.mock('./metal', () => folder('Metal'));
vi.mock('./chrome', () => folder('Chrome'));
vi.mock('./rose', () => folder('Rose'));

/** the rules of the page, as the browser gives them back */
let rules: string[] = [];
let pictures: string[] = [];
let faces: string[] = [];
let load: (face: string) => Promise<unknown>;

beforeEach(() => {
  rules = []; pictures = []; faces = [];
  load = async () => [];
  vi.stubGlobal('document', {
    get styleSheets() { return [{ cssRules: rules.map((cssText) => ({ cssText })) }]; },
    fonts: { load: (face: string) => { faces.push(face); return load(face); } },
  });
  vi.stubGlobal('Image', class { set src(url: string) { pictures.push(url); } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

/** whether it has come by now, without waiting for it */
const watch = (id: SkinId) => {
  const seen = { come: false };
  loadSkin(id).then(() => { seen.come = true; });
  return seen;
};

describe('fetching a style', () => {
  it('fetches the pictures its sheet names, each once, and no other', async () => {
    rules = [
      `@layer skin { [data-skin="glass"] { --pane: url(/media/pane.svg), url(/media/dots.svg); .ui-sheet { background: url("/media/pane.svg"); } .ui-btn { border-image: url('/media/btn.svg') 8; } .ico { fill: url("#dye-steel"); stroke: url(#dye-or); } } }`,
      `@layer skin { [data-skin="metal"] { .ui-sheet { background: url("/media/plate.svg"); } } }`,
      '.game-panel { background: url("/media/old.svg"); }',
    ];
    await loadSkin('glass');
    expect(pictures).toEqual(['/media/pane.svg', '/media/dots.svg', '/media/btn.svg']);
    expect(faces).toEqual(['Glass', '700 Glass']);
  });

  it('is there as soon as its typefaces are', async () => {
    let come!: () => void;
    const first = new Promise<void>((resolve) => { come = resolve; });
    load = async (face) => (face === 'Metal' ? first : undefined);
    const metal = watch('metal');
    await vi.waitFor(() => expect(faces).toHaveLength(2));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(metal.come).toBe(false);
    come();
    await vi.waitFor(() => expect(metal.come).toBe(true));
  });

  it('does not wait long for a typeface that does not come, and not at all for one that cannot', async () => {
    vi.useFakeTimers();
    load = () => new Promise(() => {});
    const chrome = watch('chrome');
    await vi.waitFor(() => expect(faces).toHaveLength(2));
    await vi.advanceTimersByTimeAsync(1400);
    expect(chrome.come).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(chrome.come).toBe(true);

    load = async () => { throw new Error('no such face'); };
    const rose = watch('rose');
    await vi.advanceTimersByTimeAsync(1);
    await vi.waitFor(() => expect(rose.come).toBe(true));
  });
});
