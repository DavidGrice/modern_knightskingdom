// @vitest-environment happy-dom
// The satchel: its figure has in hand what the player has.
import '@/testing/page';
import { act, cleanup, render } from '@testing-library/react';
import { createElement as h, type ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { readyWeapon } from '@/game/combat';
import type { Design } from '@/game/crafting/designs';
import { inHand } from '@/game/crafting/pieces';
import { useGameStore } from '@/game/store/gameStore';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import InventoryPanel from './InventoryPanel';

let holds: { arms: { weapon: string }; design?: Design | null };
vi.mock('../character/RotatablePreview', () => ({ default: ({ held }: { held: (rig: object) => ReactNode }) => held({}) }));
vi.mock('../character/gear/armor', () => ({ Armour: () => null }));
vi.mock('../character/gear/held', () => ({ Armed: (props: typeof holds) => { holds = props; return null; } }));

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(audio, 'play').mockReturnValue(null);
  begin({ unlocks: ['smithing'] });
  readyWeapon('sword');
});

it('the figure holds the weapon that the player has chosen, as it was made, and not the finest', () => {
  game().addItems({ sword: 1, sword_crested: 1, halberd_forged: 1 });
  render(h(InventoryPanel));
  expect(holds).toMatchObject({ arms: { weapon: 'sword' }, design: { plan: 'crested', metal: 'silver' } });
  act(() => {
    useGameStore.setState(({ inventory }) => ({ inventory: { ...inventory, gold: 45 } }));
    game().takeInHand('m1');
    game().forge({ kind: 'sword', plan: 'base', metal: 'gold', grip: 'plain', jewels: [] }, 'm1');
  });
  expect(holds.design).toBe(inHand(game().pieces, 'sword'));
  expect(holds.design).toMatchObject({ plan: 'base', metal: 'gold' });
  cleanup();
  readyWeapon('halberd');
  render(h(InventoryPanel));
  expect(holds).toMatchObject({ arms: { weapon: 'halberd' }, design: { kind: 'halberd', plan: 'forged' } });
});
