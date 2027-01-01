// @vitest-environment happy-dom
// What one buys and sells, at the merchant's and in the hall of a guild: at the very price that is written there.
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GUILD_BY_ID, SWITCH_TITHE } from '@/game/data/guilds';
import { BUY_OFFERS } from '@/game/data/trade';
import type { GameState } from '@/game/store/gameStore';
import { listen } from '@/testing/voices';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import Panels from '../Panels';

beforeEach(() => { listen(); vi.spyOn(audio, 'play').mockImplementation(() => null); return () => { vi.restoreAllMocks(); }; });
const open = (more: Partial<GameState>) => { begin(more); render(h(Panels)); };
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const press = (name: string | RegExp) => fireEvent.click(button(name));
const page = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const tabs = () => screen.getAllByRole('tab').map((tab) => tab.textContent);
const costs = (name: RegExp) => Number(/for (\d+) gold/.exec(button(name).textContent!)![1]);

describe('the merchant', () => {
  it('buys one, or all there are, for what the button says', () => {
    open({ panel: 'shop', inventory: { wood: 30, gold: 5 } });
    const one = costs(/^Sell one/);
    press(/^Sell one/);
    expect(game().inventory).toMatchObject({ wood: 29, gold: 5 + one });
    const all = costs(/^Sell all/);
    press(/^Sell all/);
    expect(game().inventory).toMatchObject({ wood: 0, gold: 5 + one + all });
    expect([button(/^Sell one/).disabled, screen.getByRole('status').textContent]).toEqual([true, 'You have none left.']);
    expect(screen.getByText(/^There is plenty of it about, so its price is \d+% lower than usual\.$/)).toBeTruthy();
  });

  it('says so when there is nothing he would buy', () => {
    open({ panel: 'shop', inventory: { gold: 5 } });
    expect(screen.getByText('You have nothing that a merchant would buy.')).toBeTruthy();
  });

  it('sells what he has to whoever can pay for it', () => {
    open({ panel: 'shop', inventory: { gold: 20 } });
    page('Buy');
    const cost = costs(/^Buy for/), { item, qty } = BUY_OFFERS[0];
    press(/^Buy for/);
    expect(game().inventory).toMatchObject({ [item]: qty, gold: 20 - cost });
    press(/^Crossbow/);
    expect([button(/^Buy for/).disabled, screen.getByRole('status').textContent]).toEqual([true, expect.stringMatching(/^You need \d+ more gold\.$/)]);
  });
});

describe('the hall of a guild', () => {
  const { id, world, name } = GUILD_BY_ID.woodsmen;
  const stats = () => ({ ...game().stats, nodesHarvested: { tree: 25 } } as GameState['stats']);
  const hall = (more: Partial<GameState> = {}) => { begin(); open({ panel: 'guild', destination: world, ...more }); };

  it('takes nobody who has not proven themselves, and has nothing else for them', () => {
    hall();
    expect([screen.getByRole('dialog', { name }) !== null, tabs(), button('Join this guild').disabled]).toEqual([true, ['The guild'], true]);
  });

  it('is joined by whoever has, and then has a store and work', () => {
    hall({ stats: stats() });
    press('Join this guild');
    expect([game().guild, tabs()]).toEqual([id, ['The guild', 'Store', 'Work']]);
    expect(screen.getByText('Lodge Hand')).toBeTruthy();
  });

  it('takes a member of another for a price, and only if they have that', () => {
    hall({ stats: stats(), guild: 'miners', inventory: { gold: SWITCH_TITHE - 1 } });
    expect(button(/^Change to this guild/).disabled).toBe(true);
    act(() => { game().addItems({ gold: 1 }, 'grant'); });
    press(/^Change to this guild/);
    expect([game().guild, game().inventory.gold]).toEqual([id, 0]);
  });

  it('sells some things only from a rank on', () => {
    hall({ guild: id, inventory: { gold: 100 } });
    page('Store');
    press(/^Buy for/);
    expect(game().inventory.axe).toBe(1);
    press(/^6 Planks/);
    expect([button(/^Buy for/).disabled, screen.getByRole('status').textContent]).toEqual([true, 'From the rank of Journeyman Woodsman']);
  });

  it('gives work, and takes it back when it is done', () => {
    hall({ guild: id });
    page('Work');
    press('I will do it.');
    expect(game().sideQuest?.npcId).toBe(id);
    expect(screen.queryByRole('button', { name: 'Hand it in.' })).toBeNull();
    act(() => { game().sideQuest!.have = 999; game().addItems({ wood: 999, plank: 999 }, 'grant'); });
    press('Hand it in.');
    expect([game().sideQuest, game().completedSideQuests.length]).toEqual([null, 1]);
  });
});
