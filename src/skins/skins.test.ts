// Holds every style to what a style is: it paints, and leaves sizes and places to the kit; it has a colour for every word
// and its ground, and each can be read; it leaves no part of the kit bare; what it names is there.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { list } from 'postcss';
import { describe, expect, it } from 'vitest';
import { contrast, covers, isOrnament, PLACES, readCss, type CssRule } from '@/testing/css';
import { DRESS_THE_PAGE, GROUNDS } from './early';
import { DEFAULT_SKIN, isSkin, SKINS, type SkinId } from './rows';

const HERE = new URL('./', import.meta.url), SRC = new URL('../', HERE);
const KIT = ['kit', 'readings'].flatMap((sheet) => readCss(new URL(`components/ui/kit/${sheet}.css`, SRC)));
const SCREENS = ['door/door', 'hud/hud', 'hud/window', 'hud/build/build', 'hud/forge/forge', 'hud/map/map', 'hud/satchel/satchel', 'hud/crafting/crafting', 'hud/quests/quests', 'hud/roster/roster', 'hud/lore/lore', 'hud/chess/chess', 'hud/talk/talk', 'hud/shop/shop', 'hud/travel/travel', 'hud/looks/lookings', 'hud/pieces/pieces'].flatMap((sheet) => readCss(new URL(`components/${sheet}.css`, SRC)));

const names = (rules: CssRule[]) => new Set(rules.flatMap(({ says }) => says.map(([what]) => what)).filter((what) => what.startsWith('--')));
const asked = (value: string) => [...value.matchAll(/var\((--[\w-]+)/g)].map(([, name]) => name);

/** the measures of the kit, with what each is where no style says otherwise */
const MEASURES = new Map(KIT.filter(({ selectors, within }) => selectors[0] === ':root' && within.length === 1).flatMap(({ says }) => says).filter(([what]) => what.startsWith('--')));
/** what components and whole screens say of themselves, in the element (`style={{ '--v': … }}`) or in their own sheet */
const SAID_ELSEWHERE = new Set([
  ...names(SCREENS),
  ...['components/ui', 'components/ui/kit', 'components/door', 'components/hud', 'components/hud/build', 'components/hud/forge', 'components/hud/map', 'components/hud/satchel', 'components/hud/crafting', 'components/hud/quests', 'components/hud/roster', 'components/hud/lore', 'components/hud/chess', 'components/hud/talk', 'components/hud/shop', 'components/hud/travel', 'components/hud/looks', 'components/hud/pieces', 'components/character/looks'].flatMap((folder) => readdirSync(new URL(folder, SRC)).filter((file) => file.endsWith('.tsx'))
    .flatMap((file) => [...readFileSync(new URL(`${folder}/${file}`, SRC), 'utf8').matchAll(/'(--[\w-]+)':/g)].map(([, name]) => name))),
]);

/** words, and the ground they stand on */
const PAIRS = [
  ['ink', 'page'], ['ink-2', 'page'], ['bad', 'page'], ['card-ink', 'card'], ['cover-ink', 'cover'], ['btn-ink', 'btn'], ['main-ink', 'main'],
  ['danger-ink', 'danger'], ['tab-ink', 'tab'], ['tab-on-ink', 'tab-on'], ['field-ink', 'field'], ['key-ink', 'key'], ['banner-ink', 'banner'],
] as const;
/** each part of the kit that a style has to paint, or one of a few (a chosen switch may show by itself or by its knob) */
const PARTS = [
  '.ui-sheet', '.ui-title', '.ui-tab', '.ui-tab.on', '.ui-close | .ui-close::before', '.ui-card', '.ui-btn', '.ui-btn.main', '.ui-btn.danger', '.ui-btn.quiet', '.ui-btn:disabled',
  '.ui-set', '.ui-field input', '.ui-field input:focus', '.ui-seg | .ui-seg label', '.ui-seg label.on', '.ui-slider .track', '.ui-slider .fill', '.ui-slider .knob', '.ui-switch',
  '.ui-switch.on | .ui-switch.on i', '.ui-switch i', '.ui-key', '.ui-key.on', '.ui-tile', '.ui-tile.on', '.ui-tile:disabled', '.ui-swatch', '.ui-swatch.on', '.ui-bar', '.ui-bar > i',
  '.ui-bar.stamina | .ui-bar.stamina > i', '.ui-bar.renown | .ui-bar.renown > i', 'small', '.ui-note',
  '.ui-plate', '.ui-portrait', '.ui-portrait > .picture', '.ui-slot', '.ui-slot.on', '.ui-chip', '.ui-hold .run', '.ui-hold .full', '.ui-notice', '.ui-notice.gold | .ui-notice.gold .ico', '.ui-banner',
  '.ui-tag', '.ui-said', '.ui-over', '.ui-reticle .ring', '.ui-reticle .dot', '.ui-reticle .foe', '.ui-reticle .full', '.ui-hurt', '.ui-dial | .ui-dial::before',
  '.ui-chart', '.ui-name', '.ui-name.castle', '.ui-cartouche', '.ui-legend',
];
/** what a style may do beside painting, and why */
const LEAVE: readonly (readonly [part: RegExp, what: RegExp, why: string])[] = [
  [/\.ui-head$/, /^(padding-bottom|display|align-items|gap)$/, 'the line it draws under a heading, or beside it'],
  [/\.ui-title$/, /^line-height$/, 'a painted first letter is higher than the rest'],
  [/\.ui-card h3$/, /^padding-left$/, 'a lamp before the name of a card'],
  [/\.ui-bar( > b)?$/, /^(overflow|right|z-index)$/, 'what fills a bar is shaped, and the number stands before it'],
  [/\.(track|fill|knob|ui-switch|ui-bar( > b)?)$/, /^transform$/, 'a thing that is slanted or stands on its corner'],
  [/\.ico$/, /^transform$/, 'a mark is larger on a tab that is higher than wide'],
];

describe.each(SKINS.map(({ id }) => id))('the style %s', (id: SkinId) => {
  const folder = new URL(`${id}/`, HERE), root = `[data-skin='${id}']`;
  const text = readFileSync(new URL('skin.css', folder), 'utf8'), rules = readCss(new URL('skin.css', folder));
  const base = new Map(rules.filter(({ selectors, within }) => selectors[0] === root && within.length === 1).flatMap(({ says }) => says));
  /** a selector without the style's own name, and without what narrows it to things that can be pressed */
  const plain = (selector: string) => selector.replace(`${root} `, '').replace(':where(:enabled)', '');
  const of = (part: string) => rules.filter(({ selectors }) => selectors.some((selector) => plain(selector) === part)).flatMap(({ says }) => says);
  /** a value with the style's own names filled in */
  const filled = (value: string): string => value.replace(/var\((--[\w-]+)\)/g, (all, name) => (base.has(name) ? filled(base.get(name)!) : all));

  it('has a colour for all words and grounds, and each pair can be read', () => {
    /** (a card may have its own second ink) */
    const onCards = new Map(of('.ui-card'));
    const faint = [...PAIRS.map(([ink, ground]) => [ink, ground, base.get(`--${ink}`), base.get(`--${ground}`)] as const),
      ...['ink-2', 'bad'].map((ink) => [ink, 'card', onCards.get(`--${ink}`) ?? base.get(`--${ink}`), base.get('--card')] as const),
      ['words', 'banner', filled(new Map(of('.ui-banner')).get('color') ?? 'var(--card-ink)'), base.get('--banner')] as const, // (under its title)
    ].flatMap(([ink, ground, a, b]) => {
      expect(a, ink).toMatch(/^#[0-9a-f]{6}$/);
      expect(b, ground).toMatch(/^#[0-9a-f]{6}$/);
      const seen = contrast(a!, b!);
      return seen < 4.5 ? [`${ink} on ${ground}: ${seen.toFixed(2)}`] : [];
    });
    expect(faint).toEqual([]);
  });

  it('is announced in the colours of its cover', () => {
    const { ground, ink } = SKINS.find((row) => row.id === id)!;
    expect([ground, ink]).toEqual([base.get('--cover'), base.get('--cover-ink')]);
    expect(GROUNDS).toContain(`[data-skin='${id}']{--ground:${ground};--on-ground:${ink}}`);
  });

  it('paints every part of the kit', () => {
    const PAINT = /^(color|background|border|box-shadow|fill|stroke|filter|opacity|text-decoration|--)/;
    expect(PARTS.filter((parts) => !parts.split(' | ').some((part) => of(part).some(([what]) => PAINT.test(what))))).toEqual([]);
  });

  it('never moves or sizes a thing except by the measures of the kit', () => {
    const moves = rules.flatMap(({ selectors, says, line }) => selectors.filter((selector) => !isOrnament(selector)).flatMap((selector) => says
      .filter(([what]) => PLACES.test(what) && !LEAVE.some(([part, leave]) => part.test(selector) && leave.test(what)))
      .map(([what, value]) => `${line}: ${plain(selector)} { ${what}: ${value} }`)));
    expect(moves).toEqual([]);
    // (what is turned or slanted stays where the kit has put it)
    const turns = rules.flatMap(({ selectors, says }) => (isOrnament(selectors[0]) ? [] : says)).filter(([what]) => what === 'transform').map(([, value]) => value);
    expect(turns.filter((value) => /translate/.test(value) && !value.startsWith('translateY(-50%) '))).toEqual([]);
  });

  it('sets the measures of the kit in their own kind', () => {
    const inSums = new Set([...KIT, ...SCREENS].flatMap(({ says }) => says.flatMap(([, value]) => [...value.matchAll(/calc\((?:[^()]|\([^()]*\))*\)/g)].flatMap(([sum]) => asked(sum)))));
    const LENGTH = /^-?(\d*\.?\d+(rem|em|px|vw)|0)$/;
    const wrong = rules.flatMap(({ says }) => says).filter(([name]) => MEASURES.has(name)).filter(([name, value]) => {
      if (name.startsWith('--face-')) return !/^['A-Z]/.test(value);
      if (name.startsWith('--weight-')) return !/^[4-9]00$/.test(value);
      if (name === '--title-long') return !/^\d+(\.\d+)?$/.test(value);
      if (name === '--tab-flow') return !/^(row|column)$/.test(value);
      if (name === '--tab-mark') return !/^(none|block)$/.test(value);
      // in a sum, nought needs its unit: calc(0 * -1) is no length
      return !list.space(value).every((one) => (LENGTH.test(one) && !(one === '0' && inSums.has(name))) || /^(var\(--[\w-]+\)|calc\(var\(--[\w-]+\) (\* [\d.]+|\+ [\d.]+rem)\))$/.test(one));
    });
    expect(wrong).toEqual([]);
    expect(inSums).toContain('--pad-rim'); // (it found the sums)
  });

  it('knows every name it uses, and takes none that means something else elsewhere', () => {
    const own = names(rules);
    const unknown = rules.flatMap(({ says, line }) => says.flatMap(([, value]) => asked(value).filter((name) => !own.has(name) && !names(KIT).has(name)
      && !SAID_ELSEWHERE.has(name) && !['--ground', '--on-ground'].includes(name)).map((name) => `${line}: ${name}`)));
    expect(unknown).toEqual([]);
    // `--c` is the colour a thing is told, for a swatch and for whatever a style tells the same way
    expect([...own].filter((name) => SAID_ELSEWHERE.has(name) && !MEASURES.has(name) && name !== '--c')).toEqual([]); // (a window may set a measure of the kit)
    const old = readdirSync(new URL('styles/', SRC)).filter((file) => file.startsWith('kk-')).flatMap((file) => [...readFileSync(new URL(`styles/${file}`, SRC), 'utf8').matchAll(/--[\w-]+/g)].map(([name]) => name));
    expect([...own].filter((name) => old.includes(name))).toEqual([]);
  });

  it('makes values of others only where the others are known', () => {
    // (a value on the root with a name in it that only its parts have is no value at all)
    const lost = [...base].filter(([name]) => name.startsWith('--')).flatMap(([name, value]) => asked(value).filter((other) => !base.has(other) && !MEASURES.has(other)).map((other) => `${name} asks for ${other}`));
    expect(lost).toEqual([]);
  });

  it('has every picture it names, and names every one it has', () => {
    const pictures = [...text.matchAll(/url\(([^)]+)\)/g)].map(([, url]) => url);
    const files = pictures.filter((url) => !url.startsWith('#')).map((url) => url.replace('./', ''));
    expect(files.filter((file) => !existsSync(new URL(file, folder)))).toEqual([]);
    expect(readdirSync(folder).filter((file) => file.endsWith('.svg') && !files.includes(file))).toEqual([]);
  });

  it('has a plain ground under the pictures that words stand on, for as long as they are not there', () => {
    const bare = ['.ui-sheet', '.ui-page', '.ui-card', '.door'].flatMap((part) => of(part).filter(([what]) => what === 'background')
      .map(([, value]) => list.comma(filled(value)).at(-1)!).filter((lowest) => lowest.includes('url(') && !/#[0-9a-f]{6}$/.test(lowest)).map((lowest) => `${part}: ${lowest}`));
    expect(bare).toEqual([]);
  });

  it('blurs nothing that is behind it where every picture has to be cheap', () => {
    const low = new Map(rules.filter(({ selectors }) => selectors[0] === `${root}[data-quality='low']`).flatMap(({ says }) => says));
    const there = (value: string): string => value.replace(/var\((--[\w-]+)\)/g, (all, name) => { const said = low.get(name) ?? base.get(name); return said === undefined ? all : there(said); });
    const dear = rules.flatMap(({ selectors, says, line }) => says.filter(([what, value]) => what === 'backdrop-filter' && there(value) !== 'none').map(([, value]) => `${line}: ${selectors[0]} ${value}`));
    expect(dear).toEqual([]);
  });

  it('lights up only what can be pressed, and leaves what is chosen as it is', () => {
    const lit = rules.flatMap(({ selectors, says, line }) => selectors.map((selector) => ({ selector, says, line }))).filter(({ selector }) => /:(hover|active)/.test(selector));
    expect(lit.filter(({ selector }) => /\.ui-(btn|tile)\b/.test(selector) && !selector.includes(':where(:enabled)')).map(({ selector, line }) => `${line}: ${selector}`)).toEqual([]);
    // a chosen one is pointed at too: what it is painted with has to come later than the light, or the light must leave it out
    for (const part of ['.ui-tab', '.ui-seg label']) {
      const light = lit.filter(({ selector }) => plain(selector) === `${part}:hover`);
      const chosen = rules.filter(({ selectors }) => selectors.some((selector) => plain(selector) === `${part}.on`));
      const beaten = light.flatMap(({ says, line }) => says.filter(([what]) => !chosen.some((rule) => rule.line > line && rule.says.some(([other]) => other === what))).map(([what]) => `${line}: ${what}`));
      expect(beaten, part).toEqual([]);
    }
  });

  it('brings the typefaces it is set in, in every weight it asks for, and waits for each', async () => {
    const index = readFileSync(new URL('index.ts', folder), 'utf8');
    const sheets = [...index.matchAll(/import '@fontsource\/([^']+)'/g)].map(([, sheet]) => readCss(new URL(`../node_modules/@fontsource/${sheet}`, SRC)));
    const brought = sheets.map(([{ says }]) => { const face = new Map(says); return `${face.get('font-weight')} ${face.get('font-family')!.replaceAll("'", '')}`; });
    const { default: skin } = await import(`./${id}/index.ts`);
    expect(skin.faces.map((face: string) => face.replace(' 1em ', ' ').replaceAll('"', '')).sort()).toEqual([...brought].sort());

    const said = (name: string) => base.get(name) ?? MEASURES.get(name)!, family = (name: string) => said(name).split(',')[0].replaceAll("'", '');
    const set = [['title', 'title'], ['head', 'head'], ['text', 'text'], ['btn', 'head'], ['num', 'num']].map(([weight, face]) => `${said(`--weight-${weight}`)} ${family(`--face-${face}`)}`);
    expect(set.filter((face) => !brought.includes(face))).toEqual([]);
    expect(brought.filter((face) => !set.includes(face)), 'fetched for nothing').toEqual([]);
  });
});

describe('stronger contrast', () => {
  const STRONG = readCss(new URL('contrast.css', HERE));
  const said = STRONG.flatMap(({ selectors, says, line }) => selectors.flatMap((selector) => says.map(([what, value]) => ({ line, part: selector.replace(/^\[data-contrast='more'\] ?/, ''), what, value }))));
  /** the parts of which it says this, and says it so */
  const says = (it: string, so?: string) => said.filter(({ what, value }) => (what === it || what === 'all') && (so === undefined || value === so)).map(({ part }) => part);
  /** all that the styles say of their parts */
  const PAINTED = SKINS.flatMap(({ id }) => readCss(new URL(`${id}/skin.css`, HERE)).flatMap(({ selectors, says: told, line }) => selectors.flatMap((selector) => {
    const part = selector.replace(`[data-skin='${id}']`, '').replace(':where(:enabled)', '').replace(/ \.(body|cut|line|wash)$/, ' path.$1').trim();
    return part ? told.map(([what]) => ({ id, line, part, what })) : [];
  })));
  /** a part on a screen, and in a question that is put over one */
  const everywhere = (part: string) => (part.startsWith('.ui-ask') ? [part] : [`.ui-screen ${part}`, `.ui-ask ${part}`]);

  it('is in the two colours of the style itself, and those can be read very well', () => {
    expect(said.filter(({ value }) => /#|rgb|hsl|white|black/.test(value))).toEqual([]);
    const root = new Map(said.filter(({ part }) => !part).map(({ what, value }) => [what, value])), own = names(STRONG);
    expect([root.get('--plain'), root.get('--plain-ink')]).toEqual(['var(--page)', 'var(--ink)']);
    expect(said.flatMap(({ value }) => asked(value)).filter((name) => !own.has(name) && !names(KIT).has(name) && !SAID_ELSEWHERE.has(name))).toEqual(['--page']);
    const faint = SKINS.flatMap(({ id }) => {
      const text = readFileSync(new URL(`${id}/skin.css`, HERE), 'utf8'), colour = (name: string) => text.match(new RegExp(`--${name}: (#\\w{6});`))![1];
      const seen = contrast(colour('ink'), colour('page'));
      return seen < 7 ? [`${id}: ${seen.toFixed(2)}`] : [];
    });
    expect(faint).toEqual([]);
  });

  it('leaves everything where it is, and as large', () => {
    const moves = said.filter(({ part, what }) => PLACES.test(what) && !isOrnament(part)).map(({ part, what, value }) => `${part} { ${what}: ${value} }`);
    expect(moves).toEqual(['.ui-card h3 { padding: 0 }']); // (where a style has put a lamp)
  });

  it('paints over all that any style paints, so that no word is left in a colour that was made for another ground', () => {
    const PAINT = /^(color|background|fill|stroke|opacity|filter|clip-path|(box|text)-shadow|border(-(top|right|bottom|left))?(-color)?|border-image(-source)?|outline(-color)?)$/;
    /** what has to be said to paint over it */
    const over = (what: string) => what.replace('-source', '').replace(/^outline-color$/, 'outline').replace(/^border(-(top|right|bottom|left))?(-color)?$/, 'border-color');
    const LEFT = [
      /^\.ui-swatch \{ background \}/, // a colour to choose is a colour
      /^\.door \{ background \}/, // what is under the cover, until that is painted
      /::(before|after) \{ opacity \}/, // an ornament without any paint
    ];
    const left = PAINTED.filter(({ part, what }) => PAINT.test(what) && !everywhere(part).every((one) => covers(says(over(what)), one)));
    expect(left.map(({ id, part, what, line }) => `${part} { ${what} } (${id} ${line})`).filter((one) => !LEFT.some((leave) => leave.test(one)))).toEqual([]);
  });

  it('has what is chosen the other way round, as far as a style tells it apart at all', () => {
    const chosen = PAINTED.filter(({ part, what }) => /\.(on|main)$/.test(part) && ['color', 'background'].includes(what));
    expect(new Set(chosen.map(({ part }) => part.match(/\.ui-\w+/g)!.at(-1)))).toEqual(new Set(['.ui-btn', '.ui-tab', '.ui-seg', '.ui-switch', '.ui-key', '.ui-tile', '.ui-slot']));
    const left = chosen.filter(({ part, what }) => !covers(says(what, what === 'color' ? 'var(--plain)' : 'var(--plain-ink)'), part));
    expect(left.map(({ id, part, what }) => `${part} { ${what} } (${id})`)).toEqual([]);
  });

  it('shows where the keyboard is with a ring in the ink of the words', () => {
    const rings = KIT.flatMap(({ selectors, says: told }) => (told.some(([what, value]) => what === 'outline' && value !== 'none') ? selectors : []));
    expect(rings.join().match(/\.ui-\w+/g)).toHaveLength(10);
    const seen = [...says('outline', '.1875rem solid var(--plain-ink)'), ...says('outline', '.1875rem solid currentColor')];
    expect(rings.filter((ring) => !covers(seen, ring))).toEqual([]);
  });
});

describe('the list of the styles', () => {
  it('has a folder for each, and a row for each folder', () => {
    const folders = readdirSync(HERE, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name);
    expect(folders.sort()).toEqual(SKINS.map(({ id }) => id).sort());
    const load = readFileSync(new URL('load.ts', HERE), 'utf8');
    for (const { id } of SKINS) expect(load).toContain(`${id}: () => import('./${id}'),`);
    expect(isSkin(DEFAULT_SKIN) && !isSkin('kk') && !isSkin(undefined)).toBe(true);
  });

  /** what the page says of itself before the game is there, with these words in the address and these settings kept, on a
   *  system that asks for more contrast or does not */
  const dressed = (search: string, settings: string | null | (() => never), matches = false) => {
    const said: Record<string, unknown> = {};
    const page = { documentElement: { dataset: said, style: { setProperty: (name: string, value: unknown) => { said[name] = value; } } } };
    const storage = { getItem: (key: string) => (key !== 'kk_settings' ? null : typeof settings === 'function' ? settings() : settings) };
    new Function('localStorage', 'location', 'document', 'matchMedia', DRESS_THE_PAGE)(storage, { search }, page, (query: string) => ({ matches: query === '(prefers-contrast: more)' && matches }));
    return said;
  };

  it('is asked before the page is painted: the one in the address, else the chosen one, else the first', () => {
    const named = (...asked: Parameters<typeof dressed>) => dressed(...asked).skin;
    expect(named('', '{"uiTheme":"metal"}')).toBe('metal');
    expect(named('?style=vellum', '{"uiTheme":"metal"}')).toBe('vellum');
    expect(named('?style=none', '{"uiTheme":"metal"}')).toBe('metal');
    for (const none of [null, 'null', '3', '{"uiTheme":"heraldic"}', 'not json', () => { throw new Error('storage is barred'); }]) expect(dressed('', none)).toEqual({ skin: DEFAULT_SKIN });
  });

  it('has the size of the words and the contrast with it from the start', () => {
    expect(dressed('', '{"uiTheme":"brick","wordSize":1.3,"strongContrast":true}')).toEqual({ skin: 'brick', '--ui-size': 1.3, contrast: 'more' });
    expect(dressed('', '{"uiTheme":"brick","wordSize":"large","strongContrast":false}')).toEqual({ skin: 'brick' });
  });

  it('has the contrast that the system asks for until something else has been set in the game', () => {
    expect(dressed('', null, true)).toEqual({ skin: DEFAULT_SKIN, contrast: 'more' });
    expect(dressed('', '{"uiTheme":"metal"}', true)).toEqual({ skin: 'metal', contrast: 'more' });
    expect(dressed('', '{"uiTheme":"metal","strongContrast":false}', true)).toEqual({ skin: 'metal' });
  });
});
