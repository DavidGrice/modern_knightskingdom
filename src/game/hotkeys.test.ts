import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOTKEYS, act, actionOf, beforeShutting, canDo, dropKeys, isTyping, pressKey, pressed, releaseKey } from './hotkeys';
import { closeWheel, commandWheel, steerWheel } from './commandWheel';
import { DEFAULT_KEYBINDS, KEYBIND_GROUPS, holdRebindListening } from './data/keybinds';
import { DEFENDER_ORDERS } from './data/defenderOrders';
import { WEAPON_SLOTS } from './data/weapons';
import { defenderOrders, resetDefenders } from './defenders';
import { useAppStore } from './store/appStore';
import { useGameStore, type GameState } from './store/gameStore';

const game = () => useGameStore.getState();
const key = (code: string, more: { repeat?: boolean; target?: unknown } = {}) =>
  ({ code, repeat: false, target: null, ...more }) as KeyboardEvent;
const tap = (code: string, more = {}) => { pressKey(key(code, more)); releaseKey(key(code)); };
const bind = (binds: Record<string, string>) =>
  useAppStore.setState((s) => ({ settings: { ...s.settings, keybinds: { ...DEFAULT_KEYBINDS, ...binds } } }));

/** out in the world, nothing open */
const PLAY: Partial<GameState> = { paused: false, buildMode: false, panel: 'none', interior: null, destination: null, photoMode: false, villagers: [] };

beforeEach(() => {
  bind({});
  useGameStore.setState(PLAY);
  closeWheel();
  resetDefenders(new Set());
});
afterEach(() => vi.restoreAllMocks());

describe('whose a key is', () => {
  it('a letter typed into a field is a letter; a slider or a checkbox takes none', () => {
    const el = (tagName: string, type?: string) => ({ target: { tagName, type } as unknown as EventTarget });
    expect([el('INPUT', 'text'), el('INPUT', 'search'), el('INPUT'), el('TEXTAREA')].map(isTyping)).toEqual([true, true, true, true]);
    expect([el('INPUT', 'range'), el('INPUT', 'checkbox'), el('BUTTON'), { target: null }].map(isTyping)).toEqual([false, false, false, false]);
    expect(isTyping({ target: { tagName: 'DIV', isContentEditable: true } as unknown as EventTarget })).toBe(true);

    const search = { tagName: 'INPUT', type: 'text' };
    tap('KeyI', { target: search });
    expect(game().panel).toBe('none');
    // "bronze" typed into the crafting search: no build view, no roster
    useGameStore.setState({ panel: 'crafting' });
    for (const c of 'BRONZE') tap(`Key${c}`, { target: search });
    expect([game().panel, game().buildMode, commandWheel.open]).toEqual(['crafting', false, false]);
    // and Escape still leaves the panel from inside it
    tap('Escape', { target: search });
    expect(game().panel).toBe('none');
  });

  it('Escape has the open window let go of what it holds first, and shuts it the next time', () => {
    useGameStore.setState({ panel: 'skills' });
    const letGo = vi.fn(), done = beforeShutting(letGo);
    tap('Escape');
    expect([letGo.mock.calls.length, game().panel]).toEqual([1, 'skills']);
    done();
    tap('Escape');
    expect([letGo.mock.calls.length, game().panel]).toEqual([1, 'none']);
  });

  it('a held key gives its order once', () => {
    pressKey(key('KeyI'));
    for (let i = 0; i < 5; i++) pressKey(key('KeyI', { repeat: true }));
    expect(game().panel).toBe('inventory');
    pressKey(key('Escape'));
    for (let i = 0; i < 4; i++) pressKey(key('Escape', { repeat: true }));
    expect([game().panel, game().paused]).toEqual(['none', false]);
  });

  it('a key that Options is waiting to bind is nobody\'s order', () => {
    const release = holdRebindListening();
    expect([actionOf(key('KeyE')), pressed(key('KeyR'), 'dodge')]).toEqual([null, false]);
    release();
    expect([actionOf(key('KeyE')), pressed(key('KeyR'), 'dodge')]).toEqual(['interact', true]);
  });

  it('follows the player\'s own bindings, and of two actions on one key the first', () => {
    bind({ inventory: 'KeyZ' });
    tap('KeyI');
    expect(game().panel).toBe('none');
    tap('KeyZ');
    expect(game().panel).toBe('inventory');
    bind({ minimap: 'KeyJ' });
    expect(actionOf(key('KeyJ'))).toBe('quests');
  });
});

describe('the keys\' table', () => {
  it('has a row for every action the options list, but for what is held to move, to look and to act, and the roll: these are listened for elsewhere', () => {
    const elsewhere = [...KEYBIND_GROUPS.find((g) => g.label === 'Movement')!.actions.map((a) => a.id), 'interact', 'dodge'];
    const listed = KEYBIND_GROUPS.flatMap((g) => g.actions.map((a) => a.id));
    expect(Object.keys(HOTKEYS).sort()).toEqual(listed.filter((a) => !elsewhere.includes(a)).sort());
    expect(Object.keys(HOTKEYS)).toEqual(expect.arrayContaining([...WEAPON_SLOTS, 'swapWeapon', 'accept', 'inventory', 'help']));
  });

  it('says when each key acts', () => {
    const states: Record<string, Partial<GameState>> = {
      play: {}, panel: { panel: 'skills' }, build: { buildMode: true }, paused: { paused: true },
    };
    const acts = Object.fromEntries(Object.entries(HOTKEYS).map(([id, h]) => [
      id, Object.keys(states).filter((s) => h.when({ ...game(), ...states[s] })).join(' '),
    ]));
    expect(acts).toEqual({
      inventory: 'play panel build', craft: 'play panel build', quests: 'play panel build', skills: 'play panel build',
      emotes: 'play panel', roster: 'play panel', lore: 'play panel', bestiary: 'play panel', camera: 'play panel',
      build: 'play build', minimap: 'play', scan: 'play', tactics: 'play', photoMode: 'play', help: 'play', swapWeapon: 'play',
      sword: 'play', halberd: 'play', spear: 'play', crossbow: 'play', longbow: 'play', accept: 'play', mark: 'play',
    });
  });

  it('goes for a key and for a finger on a button: what cannot be done just now is not done', () => {
    useGameStore.setState({ panel: 'crafting' });
    tap('KeyB');
    act('build');
    expect([canDo('build'), game().buildMode]).toEqual([false, false]);
    useGameStore.setState({ panel: 'none' });
    act('build');
    expect([canDo('build'), game().buildMode]).toEqual([true, true]);
    act('dance');
    expect(canDo('dance')).toBe(false);
  });

  it('the map shows more of the land at one press of its key and less at the next, but not behind a window', () => {
    const reach = () => useAppStore.getState().settings.mapReach;
    expect(reach()).toBe('near');
    tap('KeyM');
    expect(reach()).toBe('far');
    useGameStore.setState({ panel: 'crafting' });
    tap('KeyM');
    expect(reach()).toBe('far');
    useGameStore.setState({ panel: 'none' });
    tap('KeyM');
    expect(reach()).toBe('near');
  });

  it('and not where one is shown all of a place, however far the map is set to show', () => {
    const at = (st: Partial<GameState>) => HOTKEYS.minimap.when({ ...game(), ...st });
    expect([at({ interior: 'h1' }), at({ destination: 'arena' }), at({ destination: 'dungeon' }), at({ destination: 'template-02' })]).toEqual([false, false, true, true]);
  });

  it('the build view opens at home and on land the player holds, never in a room', () => {
    const at = (st: Partial<GameState>) => HOTKEYS.build.when({ ...game(), ...st });
    expect(at({ destination: 'template-02' })).toBe(false);
    expect(at({ destination: 'template-02', claimedWorlds: { 'template-02': true } as unknown as GameState['claimedWorlds'] })).toBe(true);
    expect(at({ interior: 'keep' as unknown as GameState['interior'] })).toBe(false);
  });

  it('a panel\'s key shuts it again, and takes the place of another\'s', () => {
    tap('KeyI');
    tap('KeyJ');
    expect(game().panel).toBe('quests');
    tap('KeyJ');
    expect(game().panel).toBe('none');
  });
});

describe('Escape', () => {
  it('leaves the panel, then the build view, then pauses, then plays on', () => {
    useGameStore.setState({ buildMode: true, panel: 'inventory' });
    const after = () => { tap('Escape'); return [game().panel, game().buildMode, game().paused]; };
    expect([after(), after(), after(), after()]).toEqual([
      ['none', true, false], ['none', false, false], ['none', false, true], ['none', false, false],
    ]);
  });
});

describe('the order wheel', () => {
  const FOLLOW = DEFENDER_ORDERS.findIndex((o) => o.id === 'follow');
  /** point the wheel at an order: sector 0 at the top, clockwise */
  const pointAt = (i: number) => {
    const a = (i / DEFENDER_ORDERS.length) * Math.PI * 2;
    steerWheel(Math.sin(a) * 90, -Math.cos(a) * 90);
  };

  it('gives the order pointed at as its key comes up', () => {
    pressKey(key('KeyT'));
    expect(commandWheel.open).toBe(true);
    pointAt(FOLLOW);
    releaseKey(key('KeyW')); // another key coming up is not it
    expect(commandWheel.open).toBe(true);
    releaseKey(key('KeyT'));
    expect([commandWheel.open, defenderOrders.order]).toEqual([false, 'follow']);
  });

  it('gives none let go in the middle, after Escape, in a pause, or once the window was left', () => {
    const before = defenderOrders.order;
    tap('KeyT');
    for (const interrupt of [() => pressKey(key('Escape')), () => useGameStore.setState({ paused: true }), () => dropKeys()]) {
      useGameStore.setState(PLAY);
      pressKey(key('KeyT'));
      pointAt(FOLLOW);
      interrupt();
      releaseKey(key('KeyT'));
      expect([commandWheel.open, defenderOrders.order]).toEqual([false, before]);
    }
  });
});
