import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CULTIVATED_PLOTS } from '@/game/data/cultivatedPlots';
import { GROUNDS } from '@/game/data/grounds';
import { ITEMS } from '@/game/data/items';
import { SIGN_FONT } from './SignText';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const sources = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? sources(p) : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
});

describe('lettering in the world', () => {
  it('has its font in public/, as a WOFF and with its licence', () => {
    const font = fs.readFileSync(path.join(ROOT, 'public', SIGN_FONT));
    expect(font.subarray(0, 4).toString('latin1')).toBe('wOFF');
    expect(fs.readFileSync(path.join(ROOT, 'public/fonts/inter-LICENSE.txt'), 'utf8')).toContain('SIL Open Font License');
  });

  it('is only ever drawn by SignText: a bare <Text> asks a CDN for its font and holds the whole game until it comes', () => {
    const bare = sources(path.join(ROOT, 'src'))
      .filter((f) => /import \{[^}]*\bText\b[^}]*\} from '@react-three\/drei'/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.basename(f));
    expect(bare).toEqual(['SignText.tsx']);
  });

  it('writes only letters the font has: a missing one sends the text library back to the CDN for another font', () => {
    const names = [...GROUNDS, ...CULTIVATED_PLOTS, ...Object.values(ITEMS)].map((x) => x.name);
    expect(names.filter((n) => !/^[\x20-\xff\u2010-\u2026]*$/.test(n))).toEqual([]);
  });
});
