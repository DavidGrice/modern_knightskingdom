// @vitest-environment happy-dom
// The wheel of orders: there while it is held open, with the one the mouse points at told in its middle; and pressed with a finger.
import '@/testing/page';
import { fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeWheel, commandWheel, openWheel, steerWheel } from '@/game/commandWheel';
import { DEFENDER_ORDERS } from '@/game/data/defenderOrders';
import { defenderOrders } from '@/game/defenders';
import type { Villager } from '@/game/types';
import { framesByHand } from '@/testing/frames';
import { begin } from '@/testing/session';
import OrderWheel from './OrderWheel';
import TouchMenu from './TouchMenu';

vi.mock('@/lib/audio', () => ({ audio: { play() {}, playVoice() {}, stopVoice() {} } }));
const frames = framesByHand();
const GUARD = { id: 'g', name: 'Wat', job: 'defender' } as Villager;
beforeEach(() => { begin({ villagers: [GUARD] }); defenderOrders.order = 'patrol'; });
afterEach(() => { closeWheel(); defenderOrders.order = 'patrol'; });

describe('the wheel of orders', () => {
  it('is there while it is open, and tells what the one does that the mouse points at', () => {
    openWheel(DEFENDER_ORDERS.length);
    render(h(OrderWheel));
    expect(screen.getByRole('status').textContent).toBe('Point at an order. You have 1 defender.');
    steerWheel(0, -90);
    frames.later();
    expect([screen.getByRole('status').textContent, screen.getByRole('button', { name: DEFENDER_ORDERS[0].label }).getAttribute('aria-pressed')]).toEqual([DEFENDER_ORDERS[0].desc, 'true']);
  });

  it('is opened by a button on a touch screen, and an order given by a finger', () => {
    render([h(TouchMenu, { key: 'menu' }), h(OrderWheel, { key: 'wheel' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Orders' }));
    frames.later();
    fireEvent.click(screen.getByRole('button', { name: 'Follow me' }));
    expect([commandWheel.open, defenderOrders.order]).toEqual([false, 'follow']);
  });

  it('has no button where there is nobody to give orders to', () => {
    begin({ villagers: [] });
    render(h(TouchMenu));
    expect(screen.queryByRole('button', { name: 'Orders' })).toBeNull();
  });
});
