// @vitest-environment happy-dom
// The view from above: what its list offers and where, what is in hand and what can be done with it, and the two tools that ask first.
import '@/testing/page';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildActs } from '@/game/buildActs';
import { CAMPAIGN_BEATS, PLAYER_JAIL } from '@/game/data/campaign';
import { BUILDABLES, BUILDABLE_BY_ID, LAND_TIERS, MAX_LAND_TIER } from '@/game/data/buildables';
import { STARTER_BLUEPRINTS } from '@/game/data/blueprints';
import { campaignMark } from '@/game/campaign';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import type { PlacedBuilding } from '@/game/types';
import { begin, game } from '@/testing/session';
import { Asking } from '../../ui/kit';
import BuildView from './BuildView';
import { SET_PLANS } from '@/lib/setBuild';
import { KINDS, offered, pieceLock } from './offers';

vi.mock('@/lib/audio', () => ({ audio: { play() {}, playVoice() {}, stopVoice() {} } }));

const settings = useAppStore.getState().settings, did = vi.fn();
beforeEach(() => {
  vi.stubGlobal('innerWidth', 1600);
  vi.stubGlobal('innerHeight', 900);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  useAppStore.setState({ settings: { ...settings, inputMode: 'keyboard' } });
  did.mockClear();
  buildActs.now = Object.fromEntries(['turn', 'size', 'undo', 'look', 'near', 'snap', 'place'].map((name) => [name, (...how: unknown[]) => did(name, ...how)])) as never;
});
afterEach(() => { buildActs.now = null; vi.unstubAllGlobals(); useAppStore.setState({ settings }); });

function open(more: Partial<GameState> = {}) { begin({ buildMode: true, ...more }); return render(h('div', null, h(BuildView), h(Asking))); }
const list = () => screen.getByRole('region', { name: 'Build' });
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const press = (name: string | RegExp) => fireEvent.click(button(name));
const page = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const held = () => document.querySelector('.build-held')!.textContent!;
const pieces = () => within(screen.getByRole('group', { name: 'Pieces' })).getAllByRole('button');
const search = (words: string) => fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: words } });
const WALL = new RegExp(`^${BUILDABLE_BY_ID.stonewall.name.replace(/[()]/g, '\\$&')}`);
const house = (id: string, x: number, more: Partial<PlacedBuilding> = {}) => ({ id, type: 'stonewall', x, z: 0, rot: 0, built: 1, world: null, ...more }) as PlacedBuilding;

describe('what there is to build with', () => {
  it('is of every kind, and all of it is somewhere', () => {
    const all = KINDS.flatMap(({ id }) => offered(id, '', null));
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(BUILDABLES.filter(({ onlyAt, fixture, retired }) => !onlyAt && !fixture && !retired).length);
  });

  it('has the large pieces of the sets once, each only when its set has been built in the workshop', () => {
    const all = KINDS.flatMap(({ id }) => offered(id, '', null)), models = all.map(({ made }) => made?.of.map(({ what }) => what).join()).filter((of) => of?.startsWith('buildings/oc'));
    expect(new Set(models).size).toBe(models.length);
    const [unlocks, sets] = [[...new Set(all.flatMap(({ requiresUnlock }) => requiresUnlock ?? []))], Object.keys(SET_PLANS)];
    const cheap = all.filter(({ id }) => /^gen_oc/.test(id));
    expect(cheap.map(({ id }) => id)).toEqual(['gen_oc6095b4', 'gen_oc6095b5', 'gen_oc6098-2']); // (these are nowhere else)
    for (const b of cheap) expect([pieceLock(b, unlocks, []), pieceLock(b, unlocks, sets)], b.id).toEqual([expect.stringContaining('in the workshop first'), null]);
    expect(pieceLock(BUILDABLE_BY_ID.warcart, unlocks, [])).toBeNull();
    // what a save has of the others is still a piece of the game
    expect(BUILDABLE_BY_ID.gen_oc6098b2).toMatchObject({ retired: true, name: 'Castle Piece 24×21' });
  });

  it("has a challenge ground's own pieces there alone", () => {
    const more = (at: string) => KINDS.map(({ id }) => offered(id, '', at).length - offered(id, '', null).length);
    const only = (kind: string) => KINDS.map(({ id }) => (id === kind ? 1 : 0));
    expect([more('challenge-1'), more('challenge-2'), more('challenge-3')]).toEqual([KINDS.map(() => 0), only('walls'), only('defense')]);
  });
});

describe('the list', () => {
  it('shows one kind after the other, and puts what one presses in hand, and away again', () => {
    open({ unlocks: ['smithing', 'mining', 'keep'], inventory: { stone: 40, wood: 40, plank: 40 } });
    expect(pieces()).toHaveLength(offered('essentials', '', null).length);
    press('Walls');
    expect(pieces()).toHaveLength(offered('walls', '', null).length);
    press(WALL);
    expect([game().buildSelection, held()]).toEqual(['stonewall', expect.stringContaining(`${BUILDABLE_BY_ID.stonewall.name}Hold the left mouse button where it is to stand. Hold Shift and drag`)]);
    press('Put it away');
    expect([game().buildSelection, held()]).toEqual([null, expect.stringContaining('Nothing in hand')]);
  });

  it('finds a piece of any kind by its name, and those alone that there is enough for', () => {
    open({ inventory: {} });
    search('campfire');
    expect(pieces().map((it) => it.textContent)).toEqual([expect.stringMatching(/^CampfireYou need /)]);
    fireEvent.click(screen.getByRole('switch', { name: 'Only what I have enough for' }));
    expect(screen.queryByRole('group', { name: 'Pieces' })).toBeNull();
    search('no such thing');
    expect(list().textContent).toContain('There is no piece by that name.');
  });

  it('says what a piece waits for, and does not put it in hand', () => {
    open({ unlocks: [], inventory: { stone: 99, iron_bar: 9 } });
    search('Jail Cell');
    press(/^Jail Cell/);
    expect([game().buildSelection, pieces()[0].textContent]).toEqual([null, expect.stringContaining('You get it further on in the story.')]);
    act(() => { useGameStore.setState({ unlocks: ['smithing'] }); });
    expect(pieces()[0].textContent).toContain('Build Guarded Treasury in the workshop first.');
  });

  it("asks nothing for Richard's gift on the place he has marked, and its price once it stands", () => {
    const VI = 'challenge-6', beat = CAMPAIGN_BEATS[VI].findIndex((_, n) => campaignMark(VI, { [VI]: n }, [])?.trigger === 'build');
    open({ destination: VI, campaign: { [VI]: beat }, unlocks: BUILDABLE_BY_ID[PLAYER_JAIL].requiresUnlock ? [BUILDABLE_BY_ID[PLAYER_JAIL].requiresUnlock!] : [], inventory: {} });
    search("Richard's Jail");
    expect(pieces().map((it) => it.textContent)).toEqual([expect.stringContaining('Free there')]);
    press(/^Richard's Jail/);
    expect(held()).toContain('it costs you nothing');
    act(() => { useGameStore.setState({ buildings: [house('j', 5000, { type: PLAYER_JAIL, gift: true, world: VI })] }); });
    expect(pieces()[0].textContent).toContain('You need');
  });
});

describe('what is in hand', () => {
  it('has a button for all that its keys do', () => {
    open({ buildSelection: 'campfire', freeformBuild: true });
    for (const name of [/^Turn it/, /^Make it smaller/, /^Make it larger/, /^Take back/, /^Go round/, /^Nearer/, /^Farther/]) press(name);
    fireEvent.click(screen.getByRole('switch', { name: 'Snap to the grid' }));
    expect(did.mock.calls).toEqual([['turn'], ['size', -1], ['size', 1], ['undo'], ['look', 1], ['near', 1], ['near', -1], ['snap']]);
  });

  it('is put back if it was only to be moved', () => {
    open({ movingBuilding: house('a', 0) });
    expect(held()).toContain(`You move: ${BUILDABLE_BY_ID.stonewall.name}`);
    press('Put it back');
    expect(game().movingBuilding).toBeNull();
  });

  it('is a whole blueprint as well, and one of your own can be thrown away, if you are sure', async () => {
    open({ customBlueprints: [{ id: 'bp1', name: 'My yard', pieces: [{ type: 'campfire', dx: 0, dz: 0, rot: 0 }] }] });
    page('Blueprints');
    press(`${STARTER_BLUEPRINTS[0].name}: take it in hand`);
    expect([game().blueprintSelection, held()]).toEqual([STARTER_BLUEPRINTS[0].id, expect.stringContaining(STARTER_BLUEPRINTS[0].name)]);
    expect(screen.queryByRole('button', { name: `Throw away ${STARTER_BLUEPRINTS[0].name}` })).toBeNull();
    press('Throw away My yard');
    await act(async () => { fireEvent.click(within(document.querySelector('dialog')!).getByText('Throw it away')); });
    expect(game().customBlueprints).toEqual([]);
  });
});

describe('the tools that draw a patch', () => {
  it('take down what is in it only when one says so, and tell first what comes back', () => {
    open({ buildings: [house('a', 0), house('b', 40)] });
    page('Take down');
    expect(game().buildTool).toBe('demolish');
    act(() => game().setDemolishRect({ minX: -3, maxX: 3, minZ: -3, maxZ: 3 }));
    expect(list().textContent).toMatch(/1 piece.*You get back /);
    expect(game().buildings).toHaveLength(2);
    press('Take it all down');
    expect([game().buildings.map(({ id }) => id), game().demolishRect]).toEqual([['b'], null]);
  });

  it('dig for what it costs, and not where they cannot', () => {
    open({ inventory: { gold: 0 }, nodes: [], landTier: 1 });
    page('Dig');
    act(() => game().setDigRect({ minX: -30, maxX: -22, minZ: -30, maxZ: -22 }));
    expect([list().textContent, button('Dig it out').disabled]).toEqual([expect.stringMatching(/You need \d+ gold/), true]);
    act(() => { useGameStore.setState({ inventory: { gold: 5000 } }); });
    press('Dig it out');
    expect([game().waterworks.length, game().digRect]).toEqual([1, null]);
    game().loadFromSave(JSON.parse(JSON.stringify({ ...game().toSave(), waterworks: [] })));
  });

  it('are the page of the list that is open, also by their keys, and at home alone for the diggers', () => {
    const { unmount } = open();
    act(() => game().setBuildTool('dig'));
    expect(screen.getByRole('tab', { name: 'Dig' }).getAttribute('aria-selected')).toBe('true');
    act(() => game().setBuildTool('build'));
    expect(screen.getByRole('tab', { name: 'Pieces' }).getAttribute('aria-selected')).toBe('true');
    unmount();
    open({ destination: 'template-03' });
    expect(screen.getAllByRole('tab').map((it) => it.textContent)).toEqual(['Pieces', 'Blueprints', 'Take down']);
  });
});

describe('on a phone', () => {
  const phone = (more: Partial<GameState> = {}) => {
    vi.stubGlobal('innerWidth', 390);
    vi.stubGlobal('innerHeight', 664);
    useAppStore.setState({ settings: { ...settings, inputMode: 'touch' } });
    return open(more);
  };
  const listed = () => !!document.querySelector('.build-list');

  it('has the list or what is in hand, so that the ground is to be seen', () => {
    phone({ inventory: { wood: 40, stone: 40 } });
    expect([listed(), !!document.querySelector('.build-held')]).toEqual([true, false]);
    press(/^Campfire/);
    expect([listed(), held()]).toEqual([false, expect.stringMatching(/^CampfireTap where it is to stand\./)]);
    press('Put it away');
    expect(listed()).toBe(true);
    page('Take down');
    expect([listed(), held()]).toEqual([false, expect.stringContaining('Draw your finger over all that is to go.')]);
    act(() => game().setDemolishRect({ minX: -3, maxX: 3, minZ: -3, maxZ: 3 }));
    expect(listed()).toBe(true);
    press('Leave it');
    press('Back to the list');
    expect([listed(), game().buildTool]).toEqual([true, 'build']);
  });

  it('puts down by a button what a finger has laid', () => {
    buildActs.ready = { many: 4, can: true };
    phone({ buildSelection: 'stonewall', inventory: { stone: 99 } });
    press('Build 4');
    expect(did.mock.calls).toEqual([['place']]);
    buildActs.ready = { many: 0, can: false };
  });
});

describe('the list, whatever one does meanwhile', () => {
  it('is as one has left it', () => {
    open({ inventory: {} });
    press('Walls');
    fireEvent.click(screen.getByRole('switch', { name: 'Only what I have enough for' }));
    act(() => game().setBuildTool('demolish'));
    act(() => game().setBuildTool('build'));
    expect([button('Walls').getAttribute('aria-pressed'), screen.getByRole('switch', { name: 'Only what I have enough for' }).getAttribute('aria-checked')]).toEqual(['true', 'true']);
    expect(list().textContent).toContain('You can build none of these just now.');
  });
});

describe('the land', () => {
  it('grows by a deed one can pay for, as far as it goes', () => {
    open({ inventory: { gold: LAND_TIERS[1].cost - 1 } });
    page('Land');
    expect(button('Buy the deed').disabled).toBe(true);
    act(() => { useGameStore.setState({ inventory: { gold: LAND_TIERS[1].cost } }); });
    press('Buy the deed');
    expect(game().landTier).toBe(1);
    act(() => { useGameStore.setState({ landTier: MAX_LAND_TIER }); });
    expect(list().textContent).toContain('All of the barony is yours.');
  });

  it('is left by the button of the list', () => {
    open();
    press('Close');
    expect(game().buildMode).toBe(false);
  });
});
