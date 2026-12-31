// @vitest-environment happy-dom
// The window of the forge as one uses it: a weapon chosen piece by piece, made, made over, taken in hand and melted down; jewels
// cut finer; and bars, one or as many as there is iron for.
import '@/testing/page';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Asking } from '@/components/ui/kit';
import { readyWeapon, weaponInHand } from '@/game/combat';
import { itemOf, standard, type Design } from '@/game/crafting/designs';
import type { Jewel } from '@/game/crafting/jewels';
import { ARMORY, SATCHEL, inHand, type Piece } from '@/game/crafting/pieces';
import { ZERO_XP } from '@/game/store/persistence';
import { useGameStore } from '@/game/store/gameStore';
import type { ItemId } from '@/game/types';
import { audio } from '@/lib/audio';
import { MARKS } from '@/lib/marks';
import { begin, game } from '@/testing/session';
import { menuPads } from '../../fps/GamepadMenuController';
import Panels from '../Panels';
import ForgeWindow from './ForgeWindow';

/** the weapon that lies there to be looked at, and whether one sees it from close by */
let shown: Design, near: boolean;
vi.mock('./OnShow', () => ({ default: ({ design, close }: { design: Design; close?: boolean }) => { [shown, near] = [design, !!close]; return null; } }));

type Stock = Partial<Record<ItemId, number>>;
const RUBY: Jewel = { stone: 'ruby', cut: 'clear' }, DIAMOND: Jewel = { stone: 'diamond', cut: 'perfect' };
const sword = (more: Partial<Design> = {}): Design => ({ ...standard('sword', 'base'), ...more });
const STEEL = sword({ plan: 'forged', metal: 'steel', jewels: [RUBY] });

/** those of them that are in one place, as it counts them */
const counted = (weapons: (Design & Partial<Piece>)[], place: string) => {
  const stock: Stock = {};
  for (const { at = SATCHEL, ...design } of weapons) if (at === place) stock[itemOf(design)] = (stock[itemOf(design)] ?? 0) + 1;
  return stock;
};
/** opens the window at a forge, with these weapons (`m1` and on) and this much else in the satchel */
function open(weapons: (Design & Partial<Piece>)[] = [], stock: Stock = {}, more: Parameters<typeof begin>[0] = {}) {
  begin({
    panel: 'stationMenu', activeStation: 'forge', nearStations: ['forge'], unlocks: ['mining', 'smithing'],
    inventory: { ...stock, ...counted(weapons, SATCHEL) }, armory: counted(weapons, ARMORY),
    pieces: weapons.map((design, i) => ({ id: `m${i + 1}`, condition: 100, at: SATCHEL, ...design })), ...more,
  });
  return render(h(Fragment, null, h(ForgeWindow), h(Asking)));
}
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation(() => null);
  vi.spyOn(Math, 'random').mockReturnValue(0.999); // (no luck)
  vi.stubGlobal('innerWidth', 1600);
  vi.stubGlobal('innerHeight', 900);
  readyWeapon('sword');
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const press = (name: string | RegExp) => fireEvent.click(button(name));
/** turns to one of the things there are to choose, or to one of the window's pages */
const turnTo = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const page = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const said = () => screen.getByRole('status').textContent;
const own = (kind: Design['kind'] = 'sword') => game().pieces.filter((piece) => piece.kind === kind);
const has = (item: ItemId) => game().inventory[item] ?? 0;
/** the words of each line under a heading */
const under = (heading: string | RegExp) => within(screen.getByRole('heading', { name: heading }).parentElement!).queryAllByRole('listitem').map((line) => line.textContent);

describe('what the window opens on', () => {
  it('is there for whoever uses a forge, and for no other station', () => {
    begin({ panel: 'stationMenu', activeStation: 'forge', nearStations: ['forge', 'campfire'] });
    render(h(Panels));
    expect(screen.getByRole('dialog', { name: 'Forge' })).toBeTruthy();
    act(() => useGameStore.setState({ activeStation: 'campfire' }));
    expect(screen.queryByRole('dialog', { name: 'Forge' })).toBeNull();
  });

  it('is the one in use of whatever kind they have in hand, and of any other kind that they turn to', () => {
    const halberd = standard('halberd', 'forged');
    open([STEEL, standard('halberd', 'base'), halberd, { ...sword({ metal: 'gold' }), at: ARMORY }]);
    press('Halberd');
    expect([shown, screen.getAllByText('Make it over')]).toMatchObject([halberd, [expect.anything()]]);
    press('Sword');
    // (what lies in the Armory is not at hand)
    expect([...document.querySelectorAll('.fo-own b')].map((it) => it.textContent)).toEqual(['A new one', 'Forged Steel Sword of Embers']);
    cleanup();
    readyWeapon('halberd');
    render(h(ForgeWindow));
    expect(shown).toMatchObject(halberd);
  });

  it('is the weapon in hand, just as it was made, with nothing to do about it yet', () => {
    open([STEEL, standard('halberd', 'base')]);
    expect(shown).toMatchObject(STEEL);
    expect(screen.getByRole('heading', { name: 'Forged Steel Sword of Embers' })).toBeTruthy();
    expect([said(), button('Make it over').disabled]).toEqual(['Choose what should be different about it.', true]);
    expect(screen.queryByRole('heading', { name: 'It takes' })).toBeNull();
  });

  it('or a new plain sword for whoever has none', () => {
    open([], { iron_bar: 3 });
    expect([shown, said(), button('Make it').disabled]).toEqual([sword(), 'You need 1 more Plank.', true]);
    expect(under('It takes')).toEqual(['3 Iron Bars, done', '1 Plank 0/1']);
  });
});

describe('deciding on a weapon', () => {
  it('may be done without having any of it: it says what is lacking, what comes back, and what would be different', () => {
    open([STEEL], { silver_bar: 6 });
    turnTo('Metal');
    press(/^Silver/);
    expect(shown.metal).toBe('silver');
    expect([said(), button('Make it over').disabled]).toEqual(['You get 3 Steel Bars back.', false]);
    turnTo('Grip');
    press(/^Leather/);
    expect(said()).toBe('You need 1 more Leather Strip.');
    turnTo('Drawing');
    press(/^Master's drawing/);
    expect(screen.getByRole('heading', { name: 'Crested Silver Sword of Embers' })).toBeTruthy();
    expect(under('It takes')).toEqual(['11 Silver Bars 6/11', '2 Planks 0/2', '1 Leather Strip 0/1']);
    expect(under('Beside your Forged Steel Sword of Embers')).toEqual([
      'Harm 3.6 to 4, better', 'Stamina 8 to 6.5, better', 'Stays sharp for 100 to 40 blows, worse', 'Against the dead 0% to 15% more, better',
    ]);
  });

  it('shows each metal with what there is of it, and says what the chosen one is like', () => {
    open([], { steel_bar: 4, gold: 30 });
    turnTo('Metal');
    expect(within(screen.getByRole('tabpanel')).getAllByRole('button', { name: /(Bars?|gold)$/ }).map((tile) => tile.textContent)).toEqual([
      'Iron0 Iron Bars', 'Steel4 Steel Bars', 'Blued Steel4 Steel Bars', 'Silver0 Silver Bars', 'Gold30 gold', 'Black Iron0 Black Iron Bars', 'Star Iron0 Star Iron Bars',
    ]);
    press(/^Gold/);
    expect(screen.getByText(/jewels burn brighter in it/)).toBeTruthy();
  });

  it('never makes it plainer, and says what a royal drawing takes', () => {
    open([STEEL]);
    turnTo('Drawing');
    expect([button(/^Plain drawing/).disabled, button(/^Smith's drawing/).disabled]).toEqual([true, false]);
    expect(button(/^Royal drawing/).textContent).toContain('You need a Royal Sword Drawing for that.');
    press(/^Royal drawing/);
    expect([shown.plan, said()]).toEqual(['legendary', 'You need a Royal Sword Drawing for that.']);
  });

  it('is still there for whoever goes to the next page for the bars that they lack', () => {
    open([sword()], { iron_bar: 6, wood: 9 });
    turnTo('Metal');
    press(/^Steel/);
    expect(said()).toBe('You need 3 more Steel Bars.');
    page('Bars and spells');
    press('Make 3 Steel Bars');
    page('Weapons and armor');
    expect([shown.metal, said(), button('Make it over').disabled]).toEqual(['steel', 'You get 1 Iron Bar back.', false]);
    expect(button(/^Steel/).textContent).toBe('Steel3 Steel Bars');
  });

  it('says what it will do once it is made: the fire makes it sharp, and an enchantment counts', () => {
    open([{ ...sword(), condition: 0 }], { silver_bar: 9, sword_rune: 1 });
    const does = () => under('What it does').length ? [] : [...screen.getByRole('heading', { name: 'What it does' }).parentElement!.querySelectorAll('p')].map((p) => p.textContent);
    expect(does()).toEqual([
      'A blow does 1.7 harm.', 'You are ready for the next after 0.55 seconds.', 'Each blow takes 8 stamina.', 'It is blunt, and does half of what it could.', 'There is room in it for 1 jewel.',
    ]);
    turnTo('Grip');
    press(/^Oak/); // (no work for the fire)
    expect(does()).toContain('It is blunt, and does half of what it could.');
    turnTo('Metal');
    press(/^Silver/);
    expect(does().slice(0, 4)).toEqual(['A blow does 3.4 harm.', 'You are ready for the next after 0.55 seconds.', 'Each blow takes 6.9 stamina.', 'It stays sharp for about 40 blows.']);
    expect(under('Beside your Knight Sword').slice(0, 3)).toEqual(['Harm 1.7 to 3.4, better', 'Stamina 8 to 6.9, better', 'Stays sharp for 0 to 40 blows, better']);
  });

  it('is set beside the one it is made of, not beside the one in use, and what is better or worse has a mark', () => {
    open([STEEL, sword({ grip: 'oak' })]);
    press(/^Iron Sword/);
    turnTo('Metal');
    press(/^Gold/);
    expect(under('Beside your Iron Sword').slice(0, 2)).toEqual(['Harm 3.1 to 3.4, better', 'Time between 0.55 to 0.59 s, worse']);
    const marked = (line: number, by: string) => !!document.querySelector(`.fo-differs li:nth-child(${line}) [d="${by}"]`);
    expect([marked(1, MARKS.check.line), marked(2, MARKS.warn.fill)]).toEqual([true, true]);
  });

  it('says it when it costs nothing, and what is lost', () => {
    open([standard('sword', 'forged'), sword({ grip: 'leather' })]);
    turnTo('Metal');
    press(/^Steel/);
    expect([said(), button('Make it over').disabled]).toEqual(['It costs you nothing.', false]);
    turnTo('Kind');
    press(/^Iron Sword/);
    turnTo('Grip');
    press(/^Plain/);
    expect(said()).toBe('It costs you nothing. Its leather grip is lost.');
  });

  it('offers nothing for a crossbow that would do nothing for it, and does not say how sharp it is: it never goes blunt', () => {
    open([standard('crossbow', 'base')], { steel_bar: 1 });
    press('Crossbow');
    expect(button(/^Crossbow./).textContent).toBe('CrossbowIn use');
    turnTo('Stock');
    expect(within(screen.getByRole('tabpanel')).getAllByRole('button').map((it) => it.querySelector('b')?.textContent).filter(Boolean)).toEqual(['Plain', 'Ash', 'Oak']);
    turnTo('Metal');
    press(/^Steel/);
    expect(under('Beside your Crossbow')).toEqual(['Harm 7 to 7.1, better']);
  });

  it('can all be done with a gamepad', () => {
    const down = new Set<number>(), tick = menuPads();
    vi.stubGlobal('navigator', { getGamepads: () => [{ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.has(i) })) }] });
    const push = (it: number) => { for (const held of [true, false]) { if (held) down.add(it); else down.delete(it); act(() => tick()); } };
    const to = (found: () => HTMLElement) => { for (let i = 0; document.activeElement !== found(); i++) { expect(i).toBeLessThan(60); push(13); } push(0); };
    open([sword()], { steel_bar: 3 });
    push(13);
    to(() => screen.getByRole('radio', { name: 'Metal' }));
    to(() => button(/^Steel/));
    to(() => button('Make it over'));
    expect(own()).toMatchObject([{ metal: 'steel' }]);
  });

  it('calls what the hand has hold of by its name', () => {
    open();
    const named = () => screen.getAllByRole('radio').map((it) => it.parentElement!.textContent);
    expect(named()).toEqual(['Kind', 'Drawing', 'Metal', 'Grip', 'Jewels', 'Element']);
    press('Halberd');
    expect([shown.kind, named()[3]]).toEqual(['halberd', 'Shaft']);
    press('Longbow');
    expect(named()).toEqual(['Kind', 'Drawing', 'Metal', 'Stave', 'Jewels', 'Element']);
  });
});

describe('jewels', () => {
  const MASTERS = sword({ plan: 'crested', metal: 'silver' });
  const seats = () => screen.queryAllByRole('button', { name: /Take it out$/ }).map((it) => it.textContent);

  it('are set where there is room, then in place of the last, and taken out again', () => {
    open([MASTERS], { ruby_clear: 2, diamond_perfect: 1 });
    turnTo('Jewels');
    expect([seats(), screen.getAllByText('Room for a jewel')]).toEqual([[], [expect.anything(), expect.anything()]]);
    press('Ruby Clear, 2 loose');
    press('Ruby Clear, 1 loose');
    expect(seats()).toEqual(['Clear RubyTake it out', 'Clear RubyTake it out']);
    press('Diamond Perfect, 1 loose');
    expect([shown.jewels, button(/^Ruby Clear/).textContent]).toEqual([[RUBY, DIAMOND], 'RubyClear, 1 loose']);
    expect(screen.getByText(/^Diamond: A shield keeps off 10%, 15% or 20% less of each blow\.$/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Take it out$/ })[0]);
    expect(shown.jewels).toEqual([DIAMOND]);
    press('Make it over');
    expect([own()[0].jewels, has('ruby_clear'), has('diamond_perfect')]).toEqual([[DIAMOND], 2, 0]);
  });

  it('are chosen from close by, where there is room for any', () => {
    open([MASTERS]);
    const seen = [near];
    turnTo('Jewels');
    seen.push(near);
    turnTo('Metal');
    seen.push(near);
    turnTo('Kind');
    press(/^A new one/);
    turnTo('Metal');
    press(/^Star Iron/);
    turnTo('Jewels');
    seen.push(near);
    expect(seen).toEqual([false, true, false, false]);
  });

  it('go when there is no more room for them, the last first, and are there again when one has only looked', () => {
    open([{ ...MASTERS, jewels: [RUBY, DIAMOND] }]);
    turnTo('Metal');
    press(/^Star Iron/);
    expect(shown.jewels).toEqual([RUBY]);
    press(/^Silver/);
    expect([shown.jewels, said()]).toEqual([[RUBY, DIAMOND], 'Choose what should be different about it.']);
  });

  it('have no place in a plain weapon of star iron', () => {
    open();
    turnTo('Metal');
    press(/^Star Iron/);
    turnTo('Jewels');
    expect(screen.getByText("There is no room in it for a jewel. By a master's drawing there would be.")).toBeTruthy();
  });
});

describe('an element', () => {
  const tiles = () => within(screen.getByRole('tabpanel')).getAllByRole('button').slice(1).map((tile) => tile.textContent); // (the first one makes it)
  const good = { xp: { ...ZERO_XP, smithing: 500 } };

  it('is chosen among the six, each with what it takes, and is seen in the blade at once', () => {
    open([sword()], { ruby_clear: 2 }, good);
    turnTo('Element');
    expect(tiles()).toEqual([
      'NoneQuenched in water', 'Flame2 Clear Rubies', 'FrostYou need 1 more Clear Sapphire and 1 more Clear Diamond.', 'LightningYou need 2 more Clear Sapphires.',
      'VenomYou need 2 more Clear Emeralds.', 'LightYou need 2 more Clear Diamonds.', 'DarkYou need 1 more Flawed Ruby, 1 more Flawed Sapphire, 1 more Flawed Emerald and 1 more Flawed Diamond.',
    ]);
    expect(screen.getByText(/^A blade that is quenched in ground jewels/)).toBeTruthy();
    press(/^Flame/);
    expect([shown.element, screen.getByRole('heading', { name: 'Flame Sword' })]).toEqual(['flame', expect.anything()]);
    expect(screen.getByText(/^Quenched in ground rubies\./)).toBeTruthy();
    expect(under('It takes')).toEqual(['2 Clear Rubies, done']);
    expect(under('Beside your Knight Sword')).toEqual(['Fire 0% to 12%, better']);
    // one may look at what one has no jewels for, too
    press(/^Venom/);
    expect([shown.element, said(), button('Make it over').disabled]).toEqual(['venom', 'You need 2 more Clear Emeralds.', true]);
    press(/^Flame/);
    press('Make it over');
    expect([own()[0].element, has('ruby_clear')]).toEqual(['flame', 0]);
    expect(tiles()[1]).toBe('FlameIt has that already');
  });

  it('is gone again for nothing, and nothing of it comes back', () => {
    open([sword({ element: 'light', grip: 'oak' })]);
    expect(shown.element).toBe('light');
    turnTo('Element');
    press(/^None/);
    expect([shown.element, said()]).toEqual([undefined, 'It costs you nothing. The light in its blade is lost.']);
    press('Make it over');
    expect([own()[0].element, has('diamond_clear')]).toEqual([undefined, 0]);
  });

  it('is lost, too, when another takes its place', () => {
    open([sword({ element: 'dark' })], { ruby_clear: 2 }, good);
    turnTo('Element');
    press(/^Flame/);
    expect(said()).toBe('The dark in its blade is lost.');
  });

  it('is told by its colour', () => {
    open([sword()]);
    turnTo('Element');
    const colour = (name: RegExp) => button(name).querySelector<HTMLElement>('.ui-swatch')?.style.getPropertyValue('--c');
    expect([/^None/, /^Flame/, /^Frost/, /^Lightning/, /^Venom/, /^Light[^n]/, /^Dark/].map(colour)).toEqual([undefined, '#ff3a1a', '#9fdcff', '#4aa8ff', '#4dff3a', '#fff3c8', '#4b1a8c']);
  });

  it('is not carried over to another kind of weapon, and is in the heads of what a bow shoots', () => {
    open();
    turnTo('Element');
    expect(tiles()[1]).toBe('FlameThat is work for a smith of level 3, and you are at level 0.');
    press(/^Dark/);
    turnTo('Kind');
    press('Halberd');
    turnTo('Element');
    expect(shown).toEqual(standard('halberd', 'base'));
    turnTo('Kind');
    press('Crossbow');
    turnTo('Element');
    expect(shown).toEqual(standard('crossbow', 'base'));
    expect(screen.getByText('Quenched in ground jewels, the heads of its bolts take on their nature, and it shows as they fly. The jewels are used up.')).toBeTruthy();
    press(/^Flame/);
    expect([shown.element, screen.getByRole('heading', { name: 'Flame Crossbow' }), screen.getByText(/^Their heads are quenched in ground rubies\./)]).toEqual(['flame', expect.anything(), expect.anything()]);
  });
});

describe('armor', () => {
  const pageOf = () => screen.getAllByRole('radio').map((it) => it.parentElement!.textContent);

  it('is made there like a weapon: by its drawing, if there is more than one, and of any metal', () => {
    open([standard('chestplate', 'base') as never], { silver_bar: 4, iron_bar: 2, plank: 2 });
    press('Chestplate');
    expect([shown, pageOf(), button(/^Iron Chestplate/).textContent]).toEqual([standard('chestplate', 'base'), ['Kind', 'Drawing', 'Metal'], 'Iron ChestplateWorn']);
    turnTo('Drawing');
    expect(button(/^Smith's drawing/).textContent).toBe("Smith's drawingForged Plate");
    turnTo('Metal');
    press(/^Silver/);
    expect(screen.getByText('The dead do not like to touch it.')).toBeTruthy();
    expect([screen.getByRole('heading', { name: 'Silver Chestplate' }), under('Beside your Iron Chestplate'), said()]).toEqual([expect.anything(), ['The dead 0% to 12% less, better'], 'You get 2 Iron Bars back.']);
    press('Make it over');
    expect(game().pieces).toMatchObject([{ id: 'm1', kind: 'chestplate', metal: 'silver' }]);
    turnTo('Kind');
    press('Helmet');
    expect([pageOf(), said()]).toEqual([['Kind', 'Metal'], expect.not.stringContaining('undefined')]);
  });

  it('is put on there, and the weapon in hand stays the one it was', () => {
    open([standard('helmet', 'base') as never, STEEL], { iron_bar: 2, plank: 1 });
    press('Helmet');
    press(/^A new one/);
    press('Make it');
    press('Wear this one');
    expect([inHand(game().pieces, 'helmet')!.id, weaponInHand()]).toEqual(['m3', 'sword']);
  });
});

describe('making it', () => {
  it('makes it over, and goes on with that one', () => {
    open([STEEL], { silver_bar: 6 });
    turnTo('Metal');
    press(/^Silver/);
    press('Make it over');
    expect(own()).toMatchObject([{ id: 'm1', metal: 'silver', plan: 'forged', jewels: [RUBY] }]);
    expect([has('silver_bar'), has('steel_bar'), said()]).toEqual([0, 3, 'Choose what should be different about it.']);
  });

  it('makes a new one beside those there are, which can be taken in hand then', () => {
    open([STEEL, standard('halberd', 'base')], { iron_bar: 3, plank: 1 });
    readyWeapon('halberd');
    press(/^A new one/);
    expect([shown, under(/^Beside your/).length > 0]).toEqual([sword(), true]);
    press('Make it');
    expect([own().map(({ id }) => id), weaponInHand(), said()]).toEqual([['m1', 'm3'], 'halberd', 'You have another of its kind in use.']);
    press('Use this one');
    expect([inHand(game().pieces, 'sword')!.id, weaponInHand(), said()]).toEqual(['m3', 'sword', 'Choose what should be different about it.']);
    expect(screen.getAllByRole('button', { name: /sharp$/i }).map((it) => it.textContent)).toEqual(['Knight SwordIn use, sharp', 'Forged Steel Sword of EmbersSharp']);
  });

  it('is one click: the second of two does not take it in hand', () => {
    open([STEEL], { iron_bar: 3, plank: 1 });
    press(/^A new one/);
    fireEvent.click(button('Make it'), { detail: 1 });
    fireEvent.click(button('Use this one'), { detail: 2 });
    expect(inHand(game().pieces, 'sword')!.id).toBe('m1');
    fireEvent.click(button('Use this one'), { detail: 1 });
    expect(inHand(game().pieces, 'sword')!.id).toBe('m2');
  });

  it('is not to be done away from the forge', () => {
    open([STEEL], { silver_bar: 6 });
    turnTo('Metal');
    press(/^Silver/);
    act(() => useGameStore.setState({ nearStations: [] }));
    expect([said(), button('Make it over').disabled]).toEqual(['You are not at a forge.', true]);
    turnTo('Kind');
    expect(button('Melt it down').disabled).toBe(true);
  });

  it('begins anew when the one it was to be made of is gone', () => {
    open([STEEL], { silver_bar: 11, plank: 9, ruby_clear: 1 });
    turnTo('Metal');
    press(/^Silver/);
    act(() => useGameStore.setState(({ inventory }) => ({ inventory: { ...inventory, sword_forged: 0 } })));
    expect([own(), shown.metal, button('Make it').disabled]).toEqual([[], 'silver', false]);
  });
});

describe('a name', () => {
  it('is given to one that they have, stands above it, and stays when it is made over', () => {
    open([STEEL], { silver_bar: 6 });
    fireEvent.change(screen.getByRole('textbox', { name: 'A name of its own' }), { target: { value: 'Lionheart' } });
    press('Name it');
    expect([screen.getByRole('heading', { name: 'Lionheart' }), screen.getByText('A Forged Steel Sword of Embers')]).toBeTruthy();
    turnTo('Metal');
    press(/^Silver/);
    expect([screen.getByRole('heading', { name: 'Beside your Lionheart' }), screen.getByText('A Forged Silver Sword of Embers')]).toBeTruthy();
    press('Make it over');
    expect(own()).toMatchObject([{ name: 'Lionheart', metal: 'silver' }]);
    turnTo('Kind');
    press(/^A new one/);
    expect([screen.queryByRole('textbox'), screen.getByRole('heading', { name: 'Knight Sword' })]).toEqual([null, expect.anything()]);
  });
});

describe('melting one down', () => {
  it('asks first, and says what comes back', async () => {
    open([STEEL, sword({ condition: 40 } as never)]);
    press('Melt it down');
    expect(screen.getByText('Your Forged Steel Sword of Embers is gone for good then. You get 3 Steel Bars and 1 Clear Ruby back.')).toBeTruthy();
    await act(async () => press('Go back'));
    expect(own()).toHaveLength(2);
    press('Melt it down');
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Melt it down' }).at(-1)!); });
    expect([own().map(({ id }) => id), has('steel_bar'), has('ruby_clear')]).toEqual([['m2'], 3, 1]);
    expect(button(/^Knight Sword/).textContent).toBe('Knight SwordIn use, 40% sharp');
  });
});

describe('beside the button', () => {
  const stops = () => screen.queryAllByRole('group').map((it) => [it.getAttribute('aria-label'), it.tabIndex]);

  it('what is different and what it takes is a stop for the keyboard, for there may be more of it than one sees at once', () => {
    open([STEEL]);
    expect(stops()).toEqual([]);
    turnTo('Metal');
    press(/^Silver/);
    expect(stops()).toEqual([['What is different, and what it takes', 0]]);
  });

  it('is said how many things are wanting, where they are many: which they are stands above', () => {
    open([sword()], {}, { xp: { ...ZERO_XP, smithing: 500 } });
    turnTo('Element');
    press(/^Dark/);
    expect([said(), under('It takes')]).toEqual(['You still need 4 of the things that it takes.', ['Flawed Ruby', 'Flawed Sapphire', 'Flawed Emerald', 'Flawed Diamond'].map((name) => expect.stringContaining(name))]);
  });
});

describe('in a small window', () => {
  it('what it takes is said beside the button, and stands after what there is to choose', () => {
    vi.stubGlobal('innerWidth', 390);
    vi.stubGlobal('innerHeight', 664);
    open([STEEL], { silver_bar: 6 });
    turnTo('Metal');
    press(/^Silver/);
    expect(said()).toBe('It takes 6 Silver Bars. You get 3 Steel Bars back.');
    const order = screen.getByRole('button', { name: /^Star Iron/ }).compareDocumentPosition(screen.getByRole('heading', { name: 'It takes' }));
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // (where that is many things there is no room for all of them beside it)
    act(() => useGameStore.setState((s) => ({ xp: { ...ZERO_XP, smithing: 500 }, inventory: { ...s.inventory, ruby_flawed: 1, sapphire_flawed: 1, emerald_flawed: 1, diamond_flawed: 1 } })));
    turnTo('Element');
    press(/^Dark/);
    expect(said()).toBe('You have all that it takes. You get 3 Steel Bars back.');
  });
});

describe('the pages beside the weapons', () => {
  it('make nothing away from the forge', () => {
    open([], { iron_ore: 9, wood: 9, iron_bar: 9, plank: 9, ruby_flawed: 2 }, { nearStations: [] });
    for (const name of ['Jewels', 'Bars and spells']) {
      page(name);
      const makes = within(screen.getByRole('tabpanel')).getAllByRole('button') as HTMLButtonElement[];
      expect([name, makes.length > 5, makes.filter((it) => !it.disabled)]).toEqual([name, true, []]);
    }
  });
});

describe('the page of the jewels', () => {
  it('says what each does, and cuts two into one', () => {
    open([], { ruby_flawed: 3 });
    page('Jewels');
    expect(screen.getByText('It slows whoever it strikes by 8%, 12% or 16%.')).toBeTruthy();
    const cuts = within(screen.getByRole('heading', { name: 'Ruby' }).parentElement!).getAllByRole('button') as HTMLButtonElement[];
    expect(cuts.map(({ textContent, disabled }) => [textContent, disabled])).toEqual([['Cut two into one clear', false], ['Cut two into one perfect', true]]);
    fireEvent.click(cuts[0]);
    expect([has('ruby_flawed'), has('ruby_clear'), cuts[0].disabled]).toEqual([1, 1, true]);
  });
});

describe('the page of bars and spells', () => {
  const line = (name: string) => within(screen.getByText(name, { selector: '.fo-named' }).closest('.ui-set') as HTMLElement);

  it('makes one, or as many as there is enough for', () => {
    open([], { iron_ore: 9, wood: 9 });
    page('Bars and spells');
    expect(line('Iron Bar').getByText('You have none. It takes 2 Iron Ore and 1 Wood Log.')).toBeTruthy();
    fireEvent.click(line('Iron Bar').getByRole('button', { name: /^Make one/ }));
    fireEvent.click(line('Iron Bar').getByRole('button', { name: 'Make 3 Iron Bars' }));
    expect([has('iron_bar'), has('iron_ore'), has('wood')]).toEqual([4, 1, 5]);
    fireEvent.click(line('Steel Bar').getByRole('button', { name: 'Make 2 Steel Bars' }));
    expect([has('steel_bar'), has('iron_bar')]).toEqual([2, 0]);
    expect(line('Iron Bar').getByText('You have none. It takes 2 Iron Ore and 1 Wood Log. You need 1 more Iron Ore.')).toBeTruthy();
  });

  it('has everything of the forge that is no weapon and no armor, and an enchantment only once', () => {
    open([], { iron_bar: 99, plank: 99, herb: 99, flowers: 99 });
    page('Bars and spells');
    expect([...document.querySelectorAll('.ui-set .fo-named')].map((it) => it.textContent)).toEqual([
      'Iron Bar', 'Steel Bar', 'Sword Enchantment', 'Halberd Enchantment',
    ]);
    expect(screen.getByText(/does 10% more harm/)).toBeTruthy();
    fireEvent.click(line('Sword Enchantment').getByRole('button'));
    expect([has('sword_rune'), (line('Sword Enchantment').getByRole('button') as HTMLButtonElement).disabled]).toEqual([1, true]);
    expect(line('Sword Enchantment').getByText('You have it already.')).toBeTruthy();
  });

  it('says how one learns what one cannot make yet', () => {
    open([], { iron_bar: 9, wood: 9 }, { unlocks: [] });
    page('Bars and spells');
    expect(line('Steel Bar').getByText('You have none. It takes 2 Iron Bars and 1 Wood Log. To learn it, finish the quest "Forge Ahead".')).toBeTruthy();
    expect((line('Steel Bar').getByRole('button', { name: /^Make one/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});
