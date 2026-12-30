// @vitest-environment happy-dom
// Holds the kit to what it is: sizes and places without a look of their own, the parts that a page can be made of, and what
// each of them is to a keyboard and to a screen reader.
import '@/testing/page';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { readCss } from '@/testing/css';
import Gallery from './Gallery';
import { ask, Asking, Banner, Bar, Button, Hold, KeyCap, Line, Notice, Person, Reticle, Seg, Setting, Sheet, Slot, Steps, Tabs, type Tab } from '.';

vi.mock('@/skins/Dressed', () => ({ default: ({ children }: { children: ReactNode }) => children, useSkin: () => ({ reticle: { ring: 'M0-9v18', dot: 'M-1 0h2' } }) }));

const SRC = join(import.meta.dirname, '../../..');
const RULES = ['kit', 'readings'].flatMap((sheet) => readCss(join(import.meta.dirname, `${sheet}.css`)));
/** every component there is, by its file */
const COMPONENTS = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.tsx')).map((file) => [file, readFileSync(join(SRC, file), 'utf8')] as const);
const classesIn = (text: string) => [...text.matchAll(/\.([a-z][\w-]*)/g)].map(([, name]) => name);
const KIT = new Set(RULES.flatMap(({ selectors }) => selectors.flatMap(classesIn)));

describe('the two stylesheets of the kit', () => {
  it('has no look of its own: a style brings that', () => {
    const paints = /^(background|box-shadow|text-shadow|filter|backdrop-filter|border-image|border-color|mask|clip-path|opacity)/;
    const looks = RULES.flatMap(({ selectors, says }) => says
      .filter(([what, value]) => (paints.test(what) && !/^(none|0|1|var\(--word-seen, 1\)|var\(--hurt\))$/.test(value)) || /#[0-9a-f]{3}|rgb|hsl|gradient|url\(/i.test(value))
      .map(([what, value]) => `${selectors} { ${what}: ${value} }`));
    expect(looks).toEqual(['.ui-ask::backdrop { background: rgb(0 0 0 / .6) }']); // (what is behind a question is out of reach)
  });

  it('has a rule for each part that a screen names', () => {
    const named = COMPONENTS.flatMap(([, code]) => [...code.matchAll(/['"` ](ui-[a-z]+)(?=['"` ])/g)].map(([, name]) => name));
    expect(named.length).toBeGreaterThan(20);
    expect([...new Set(named)].filter((name) => !KIT.has(name))).toEqual([]);
  });
});

describe('a screen that is made of the kit', () => {
  const SLIPS = [
    /#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|rgba?\(|hsla?\(/gi, // a colour of its own
    /(?![©®™])\p{Extended_Pictographic}/gu, // an emoji in place of a drawn mark
    /\b(confirm|alert|prompt)\(/g, // a window of the browser's: `ask`
    /\btitle=["{]/g, // and its label, which neither a finger nor the keyboard gets to see
  ];
  /** (a part that has a title of its own shows it) */
  const TITLED = COMPONENTS.flatMap(([, code]) => [...code.matchAll(/function (\w+)(?:<[^(]*>)?\(\{[^}]*\btitle\b/g)].map(([, name]) => name));
  const withoutTitles = (code: string) => code.replace(new RegExp(`<(${TITLED.join('|')})\\b[^>]*`, 'g'), '');

  it('leaves the looks to the styles and asks nothing through the browser', () => {
    const made = COMPONENTS.filter(([, code]) => /from '[^']*\/kit'/.test(code));
    expect(made.length).toBeGreaterThan(4);
    expect(TITLED).toEqual(expect.arrayContaining(['Sheet', 'Part', 'Card']));
    const slips = made.flatMap(([file, code]) => SLIPS.flatMap((slip) => [...withoutTitles(code).matchAll(slip)].map(([found]) => `${file}: ${found}`)));
    expect(slips).toEqual([]);
  });
});

describe('the parts of the kit', () => {
  /** (this browser of the tests opens a <dialog>, but leaves Escape to whoever presses it) */
  const escape = (dialog: HTMLElement) => fireEvent(dialog, new Event('cancel'));

  it('are all in the gallery', () => {
    render(h(Gallery));
    fireEvent.click(screen.getByRole('button', { name: 'Forget' }));
    const seen = new Set([...document.querySelectorAll('[class]')].flatMap((e) => [...e.classList]));
    expect([...KIT].filter((name) => !seen.has(name))).toEqual(['ui-rem', 'gone']); // (nobody is to see those)
  });

  it('a window is known by its title, and its page by its headings', () => {
    render(h(Gallery));
    const satchel = within(screen.getByRole('region', { name: 'Satchel' }));
    expect(satchel.getByRole('heading', { level: 1 }).textContent).toBe('Satchel');
    expect(satchel.getByRole('region', { name: 'What one sets' })).toBeTruthy();
    const close = vi.fn();
    render(h(Sheet, { title: 'Lore', onClose: close, children: 'words' }));
    fireEvent.click(within(screen.getByRole('region', { name: 'Lore' })).getByRole('button', { name: 'Close' }));
    expect(close).toHaveBeenCalledOnce();
  });

  it('...and so is one that is filled to its frame by a single thing, though nobody sees its title', () => {
    render(h(Sheet, { title: 'Map', filled: true, className: 'wide', onClose: () => {}, children: 'the land' }));
    const map = screen.getByRole('region', { name: 'Map' });
    expect([map.className, within(map).getByRole('heading', { level: 1 }).textContent]).toEqual(['ui-sheet filled wide', 'Map']);
  });

  it('what one sets is called by the words beside it, and says how far it is set', () => {
    render(h(Gallery));
    const music = screen.getByRole<HTMLInputElement>('slider', { name: 'Music' }), drawn = music.closest<HTMLElement>('.ui-slider')!;
    expect(music.getAttribute('aria-valuetext')).toBe('60%');
    fireEvent.change(music, { target: { value: '0.25' } });
    expect(music.getAttribute('aria-valuetext')).toBe('25%');
    expect(drawn.style.getPropertyValue('--v')).toBe('0.25');
    expect(drawn.querySelector('output')!.textContent).toBe('25%');

    const words = screen.getByRole('switch', { name: 'Subtitles' });
    expect(words.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(words);
    expect(words.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByRole('switch', { name: 'Silence' }).getAttribute('aria-checked')).toBe('true');

    const prompts = within(screen.getByRole('radiogroup', { name: 'Prompts' }));
    fireEvent.click(prompts.getByRole('radio', { name: 'Gamepad' }));
    expect(prompts.getAllByRole<HTMLInputElement>('radio').map(({ checked }) => checked)).toEqual([false, true]);

    fireEvent.click(screen.getByRole('button', { name: /^Woodsman/ }));
    fireEvent.click(screen.getByRole('button', { name: '#eac000' }));
    fireEvent.click(screen.getByRole('button', { name: 'Halberd' }));
    expect(screen.getAllByRole('button', { pressed: true }).map((e) => e.getAttribute('aria-label') ?? e.textContent)).toEqual(['WoodsmanStarts with an axe', '#eac000', 'Halberd']);
  });

  it('the page of a window is named by its tab, and each begins at its top', () => {
    const at = (page: string) => h(Sheet, { title: 'Lore', page, children: 'words' });
    const { rerender } = render(at('Foes'));
    const foes = screen.getByRole('tabpanel', { name: 'Foes' });
    foes.scrollTop = 200;
    rerender(at('Foes')); // (something has changed on it)
    expect(screen.getByRole('tabpanel', { name: 'Foes' }).scrollTop).toBe(200);
    rerender(at('Beasts'));
    expect(screen.getByRole('tabpanel', { name: 'Beasts' }).scrollTop).toBe(0);
    render(h(Sheet, { title: 'Credits', children: 'words' }));
    expect(within(screen.getByRole('region', { name: 'Credits' })).queryByRole('tabpanel')).toBeNull();
  });

  it('a key to be changed is called by what is done with it, and by itself, and is lit while it waits', () => {
    const press = vi.fn();
    const line = (on: boolean, says: string) => h(Setting, { name: 'Jump', children: h(KeyCap, { on, onPress: press, children: says }) });
    const { rerender } = render(line(false, 'Space')), key = screen.getByRole('button', { name: 'Jump Space' });
    fireEvent.click(key);
    expect(press).toHaveBeenCalledOnce();
    expect(key.classList.contains('on')).toBe(false);
    rerender(line(true, 'Press a key'));
    expect(screen.getByRole('button', { name: 'Jump Press a key' })).toBe(key);
    expect(key.classList.contains('on')).toBe(true);
  });

  it('a bar is never less than empty nor more than full', () => {
    const full = (value: number) => render(h(Bar, { of: 'vigour', value })).container.querySelector<HTMLElement>('.ui-bar')!.style.getPropertyValue('--v');
    expect([-.2, .4, 1.3].map(full)).toEqual(['0', '0.4', '1']);
  });

  it('a line of a list says what there is, how much of it, and how far that is on the way', () => {
    render(h('ul', { className: 'ui-list' },
      h(Line, { mark: 'wood', name: 'Trees felled', words: '96 more for level II.', much: '1,204', share: .5 }),
      h(Line, { name: 'Crypts cleared', much: '0', share: 0 }),
      h(Line, { name: 'Gold earned', much: '7' })));
    const [trees, crypts, gold] = screen.getAllByRole('listitem');
    const parts = (line: HTMLElement) => ['.ico', 'b', 'small', '.ui-bar', '.ui-much'].filter((part) => line.querySelector(part));
    const along = (line: HTMLElement) => line.querySelector<HTMLElement>('.ui-bar')!.style.getPropertyValue('--v');
    expect([trees, crypts, gold].map(({ textContent }) => textContent)).toEqual(['Trees felled96 more for level II.1,204', 'Crypts cleared0', 'Gold earned7']);
    expect([trees, crypts, gold].map(parts)).toEqual([['.ico', 'b', 'small', '.ui-bar', '.ui-much'], ['b', '.ui-bar', '.ui-much'], ['b', '.ui-much']]);
    expect([trees, crypts].map(along)).toEqual(['0.5', '0']); // (nothing yet, on the way to something, is a bar all the same)
  });

  it('of a few that have a colour each shows its own, and is called by its name', () => {
    const pick = vi.fn();
    render(h(Seg<string>, { label: 'What to color', options: [{ id: 'arms', name: 'Arms', colour: '#b40000' }, { id: 'legs', name: 'Legs', colour: '#101010' }, { id: 'all', name: 'All' }], value: 'arms', onPick: pick }));
    const parts = within(screen.getByRole('radiogroup', { name: 'What to color' }));
    const colours = ['Arms', 'Legs', 'All'].map((name) => parts.getByRole('radio', { name }).closest('label')!.querySelector<HTMLElement>('.ui-swatch')?.style.getPropertyValue('--c'));
    expect(colours).toEqual(['#b40000', '#101010', undefined]);
    fireEvent.click(parts.getByRole('radio', { name: 'Legs' }));
    expect(pick.mock.calls).toEqual([['legs']]);
  });

  it('somebody is shown with what they are, and how they are', () => {
    render(h(Person, { picture: h('i', { 'data-testid': 'face' }), name: 'Rowan', what: 'Squire, level 12', 'aria-label': 'You' },
      h(Bar, { of: 'vigour', value: .8, label: 'Vigour', children: '8/10' }), h(Bar, { of: 'stamina', value: .25, label: 'Stamina', thin: true })));
    const you = within(screen.getByRole('region', { name: 'You' }));
    expect(you.getByTestId('face').closest('.ui-portrait')).toBeTruthy();
    expect(you.getByText('Rowan').closest('p')!.textContent).toBe('Rowan Squire, level 12');
    // (a bar that has a name of its own can be heard as well as seen)
    expect(you.getAllByRole('meter').map((bar) => [bar.getAttribute('aria-label'), bar.getAttribute('aria-valuenow'), bar.textContent])).toEqual([['Vigour', '80', '8/10'], ['Stamina', '25', '']]);
  });

  it('what is at hand says how many there are and which key takes it, or is pressed itself', () => {
    const take = vi.fn();
    render(h('div', null,
      h(Slot, { mark: 'crossbow', name: 'Crossbow', many: 0, cap: '4', on: true }), h(Slot, { mark: 'axe', name: 'Axe', small: true }), h(Slot, { mark: 'sword', name: 'Sword', cap: '1', onPress: take })));
    const [bow, axe] = screen.getAllByRole('img');
    expect([bow, axe].map((slot) => [slot.getAttribute('aria-label'), slot.className, slot.textContent])).toEqual([['Crossbow, 0, key 4, in hand', 'ui-slot on', '04'], ['Axe', 'ui-slot small', '']]);
    const sword = screen.getByRole('button', { name: 'Sword', pressed: false });
    fireEvent.click(sword);
    expect(take).toHaveBeenCalledOnce();
  });

  it('what is done at once is done as the finger comes down, and only once; and by the mouse and the keys as ever', () => {
    const done = vi.fn(), how = [{ atOnce: true }, {}] as const;
    const times = how.map((props) => {
      const { unmount } = render(h(Slot, { mark: 'marked', name: 'Mark', onPress: done, ...props }));
      const slot = screen.getByRole('button');
      const said = ([['touch', 1], ['touch', 0], [null, 0], ['mouse', 1]] as const).map(([pointerType, detail]) => {
        done.mockClear();
        if (pointerType) fireEvent.pointerDown(slot, { pointerType });
        const down = done.mock.calls.length;
        if (detail || !pointerType) fireEvent.click(slot, { detail }); // (the second touch comes to no click, and the key right after it does)
        return [down, done.mock.calls.length];
      });
      unmount();
      return said;
    });
    expect(times).toEqual([[[1, 1], [1, 1], [0, 1], [0, 1]], [[0, 1], [0, 0], [0, 1], [0, 1]]]);
  });

  it('a key that is held has a ring round it that closes', () => {
    const { container } = render(h(Hold, { share: .4, children: 'E' }));
    const hold = container.querySelector<HTMLElement>('.ui-hold')!;
    expect([hold.textContent, hold.style.getPropertyValue('--hold')]).toEqual(['E', '0.4']);
    // (a ring of the length 1, of which `--hold` is drawn)
    expect(hold.querySelector('.full')!.getAttribute('pathLength')).toBe('1');
    expect(RULES.find(({ selectors }) => selectors.includes('.ui-hold .full'))!.says).toEqual([['stroke-dasharray', 'var(--hold) 1']]);
  });

  it('the steps of a task say how far each has got, and which are done', () => {
    render(h(Steps, { steps: [{ id: 'a', words: 'Gather wood', have: 20, need: 20 }, { id: 'b', words: 'Raise walls', have: 3, need: 8 }, { id: 'c', words: 'Ring the bell', have: 2, need: 1 }] }));
    const steps = screen.getAllByRole('listitem');
    expect(steps.map(({ textContent }) => textContent)).toEqual(['Gather wood, done', 'Raise walls 3/8', 'Ring the bell, done']);
    expect(steps.map((step) => [step.classList.contains('done'), !!step.querySelector('.ico')])).toEqual([[true, true], [false, false], [true, true]]);
  });

  it('a notice has its mark, and a banner its words and how far it has got', () => {
    const { container } = render(h('div', null, h(Notice, { mark: 'wood', children: 'You have gathered 3 wood' }), h(Notice, { gold: true, children: 'Level 5' })));
    const notices = [...container.querySelectorAll('.ui-notice')];
    expect(notices.map((notice) => [notice.textContent, notice.classList.contains('gold'), !!notice.querySelector('.ico')])).toEqual([['You have gathered 3 wood', false, true], ['Level 5', true, false]]);
    render(h('div', null, h(Banner, { title: 'Raiders on the road', role: 'alert' }, 'From the north'), h(Banner, { title: 'Raise the banner', share: .4, role: 'status' })));
    const [raid, trial] = [screen.getByRole('alert'), screen.getByRole('status')];
    expect([raid, trial].map(({ textContent }) => textContent)).toEqual(['Raiders on the roadFrom the north', 'Raise the banner']);
    expect([raid, trial].map((banner) => banner.querySelector<HTMLElement>('.ui-bar')?.style.getPropertyValue('--v'))).toEqual([undefined, '0.4']);
    expect(raid.title).toBe(''); // (its title is a line of it, no label of the browser's)
  });

  it('where one looks has the ring of the style, corners round a foe, and a circle that closes as a bow is drawn', () => {
    const drawn = (props: Parameters<typeof Reticle>[0]) => {
      const { container } = render(h(Reticle, props));
      return Object.fromEntries([...container.querySelectorAll('path')].map((path) => [path.getAttribute('class'), path]));
    };
    const plain = drawn({}), foe = drawn({ foe: true, drawn: .7 });
    expect([Object.keys(plain), Object.keys(foe)]).toEqual([['under', 'ring', 'dot'], ['under', 'ring', 'dot', 'foe', 'run', 'full']]);
    expect([plain.ring, plain.dot, plain.under].map((path) => path.getAttribute('d'))).toEqual(['M0-9v18', 'M-1 0h2', 'M0-9v18']);
    // what is drawn has something dark under it, the corners too, or it would be lost against the sky
    expect(foe.under.getAttribute('d')).toBe(`M0-9v18${foe.foe.getAttribute('d')}`);
    expect([foe.full.style.getPropertyValue('--drawn'), foe.full.getAttribute('d')]).toEqual(['0.7', foe.run.getAttribute('d')]);
    expect(drawn({ drawn: 0 }).full).toBeTruthy(); // (a bow that is only just taken up)
  });

  it('a button whose words give way in a narrow window is still called by them', () => {
    render(h(Button, { mark: 'back', brief: true, children: 'Back' }));
    const back = screen.getByRole('button', { name: 'Back' });
    expect([back.querySelector('.ico'), back.querySelector('.word')].every(Boolean)).toBe(true);
    const narrow = RULES.filter(({ selectors }) => selectors.some((s) => s.includes('.brief') && s.includes('.word')));
    expect(narrow.map(({ within }) => within.some((at) => /^@container sheet \(width < /.test(at)))).toEqual([true]);
    // (what is not displayed, or hidden, is not heard either)
    expect(narrow[0].says.map(([what]) => what).filter((what) => /^(display|visibility)$/.test(what))).toEqual([]);
  });

  it('the keyboard tabs to the chosen tab and goes on with the arrows, round and round', () => {
    const TABS: Tab<string>[] = [{ id: 'a', name: 'First', mark: 'sword' }, { id: 'b', name: 'Second', mark: 'shield' }, { id: 'c', name: 'Third', mark: 'key' }];
    const pick = vi.fn();
    const at = (on: string) => h(Tabs<string>, { label: 'Parts', tabs: TABS, on, onPick: (id) => { pick(id); view.rerender(at(id)); } });
    const view = render(at('a')), tabs = screen.getAllByRole('tab');
    const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
    expect(tabs.map(({ tabIndex }) => tabIndex)).toEqual([0, -1, -1]);
    act(() => tabs[0].focus());
    for (const [key, to] of [['ArrowRight', 1], ['ArrowRight', 2], ['ArrowRight', 0], ['ArrowLeft', 2], ['Home', 0], ['End', 2]] as const) {
      expect(press(key)).toBe(false); // (kept from the page, which would scroll)
      expect(document.activeElement, key).toBe(tabs[to]);
      expect(tabs.map((tab) => tab.getAttribute('aria-selected')), key).toEqual(tabs.map((_, i) => String(i === to)));
      expect(tabs.map(({ tabIndex }) => tabIndex), key).toEqual(tabs.map((_, i) => (i === to ? 0 : -1)));
    }
    pick.mockClear();
    expect(press('q')).toBe(true);
    expect(pick).not.toHaveBeenCalled();
  });

  it('a question has to be answered: yes, no, or Escape, which is a no', async () => {
    render(h(Asking));
    const put = (title: string) => {
      let answer!: Promise<boolean>;
      act(() => { answer = ask({ title, words: 'It cannot be brought back.', yes: 'Forget it', danger: true }); });
      return { answer, dialog: screen.getByRole('dialog', { name: title, description: 'It cannot be brought back.' }) as HTMLDialogElement };
    };
    const first = put('Forget it all?');
    expect(first.dialog.open).toBe(true);
    // the keyboard starts at what does no harm
    expect(within(first.dialog).getAllByRole('button').map(({ textContent }) => textContent)).toEqual(['Go back', 'Forget it']);
    fireEvent.click(screen.getByRole('button', { name: 'Forget it' }));
    expect(await first.answer).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();

    const second = put('Again?');
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
    expect(await second.answer).toBe(false);

    const third = put('And again?');
    escape(third.dialog);
    expect(await third.answer).toBe(false);

    // one that comes up over another answers that with a no, and has a window of its own
    const fourth = put('This?'), fifth = put('Or that?');
    expect(await fourth.answer).toBe(false);
    expect(screen.getAllByRole('dialog')).toEqual([fifth.dialog]);
    expect(fifth.dialog).not.toBe(fourth.dialog);
    // what one presses in it stays in it
    const behind = vi.fn();
    window.addEventListener('keydown', behind);
    fireEvent.keyDown(fifth.dialog, { key: 'Escape' });
    window.removeEventListener('keydown', behind);
    expect(behind).not.toHaveBeenCalled();
    escape(fifth.dialog);
    expect(await fifth.answer).toBe(false);
  });
});
