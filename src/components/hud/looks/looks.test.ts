// @vitest-environment happy-dom
// The windows in which something is given another look: the player, one of their people, and Richard's jail.
import '@/testing/page';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Knight } from '@/components/door/knight';
import { COLOUR_NAMES, PAINTS } from '@/game/data/colours';
import { DYE_ROWS } from '@/game/data/dyes';
import { FACE_OPTIONS } from '@/game/data/minifigs';
import type { GameState } from '@/game/store/gameStore';
import type { Villager } from '@/game/types';
import { audio } from '@/lib/audio';
import { begin, game, HERO } from '@/testing/session';
import Panels from '../Panels';

const seen = vi.hoisted(() => ({ knight: null as unknown }));
vi.mock('../shared/Figure', () => ({ default: ({ knight }: { knight: unknown }) => { seen.knight = knight; return null; } }));
vi.mock('@/components/character/useColours', () => ({ useColours: () => (n: number) => `rgb(${n} 0 0)` }));

beforeEach(() => { vi.spyOn(audio, 'play').mockImplementation(() => null); return () => { vi.restoreAllMocks(); }; });
const open = (more: Partial<GameState>) => { begin(more); return render(h(Panels)); };
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const press = (name: string | RegExp) => fireEvent.click(button(name));
const under = (title: string) => within(screen.getByRole('region', { name: title }));
const { headDonor, bodyDonor } = { headDonor: FACE_OPTIONS[0].id, bodyDonor: FACE_OPTIONS[0].id };

describe('how the player looks', () => {
  const own = { character: { ...HERO, headDonor, bodyDonor }, panel: 'appearance' as const };

  it('is changed there and then, and one sees it', () => {
    open(own);
    fireEvent.click(under('Face').getByRole('button', { name: FACE_OPTIONS[1].label }));
    press(COLOUR_NAMES[20]);
    expect(game().character).toMatchObject({ headDonor: FACE_OPTIONS[1].id, armColor: 20, name: HERO.name });
    expect((seen.knight as Knight).look).toMatchObject({ headDonor: FACE_OPTIONS[1].id, armColor: 20 });
  });

  it('says of a crest that is not theirs yet how it is earned', () => {
    open(own);
    const crown = under('Crest').getByRole('button', { name: /Complete every royal quest/ }) as HTMLButtonElement;
    expect(crown.disabled).toBe(true);
  });

  it('has more colors once a dye is used, which is used up', () => {
    const { item, label, swatches } = DYE_ROWS[0];
    open({ ...own, inventory: { [item]: 1 } });
    expect(screen.queryByRole('button', { name: COLOUR_NAMES[swatches[0]] })).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Use the / }).filter((it) => (it as HTMLButtonElement).disabled)).toHaveLength(DYE_ROWS.length - 1);
    press(/^Use the Woad/);
    expect([game().dyes, game().inventory[item]]).toEqual([['woad'], 0]);
    expect(button(COLOUR_NAMES[swatches[0]])).toBeTruthy();
    expect(screen.getByText(`You have opened: ${label}.`)).toBeTruthy();
  });
});

describe('how one of their people looks', () => {
  const WAT = { id: 'wat', name: 'Wat', job: 'defender', loadout: 'halberd', gear: { helmet: true, chestplate: 'forged' } } as unknown as Villager;
  const his = { villagers: [WAT], equippingVillagerId: 'wat', panel: 'npcEquip' as const };

  it('is without the armor that would hide it, and can be put back', () => {
    open(his);
    expect(seen.knight).toMatchObject({ weapon: 'fists', shield: false, helmet: false, plate: null });
    expect(button('Back to how they came').disabled).toBe(true);
    press(COLOUR_NAMES[20]);
    expect(game().villagers[0].look).toEqual({ armColor: 20 });
    fireEvent.click(under('Face and dress').getAllByRole('button')[3]);
    expect(Object.keys(game().villagers[0].look!).sort()).toEqual(['armColor', 'bodyDonor', 'headDonor']);
    press('Back to how they came');
    expect(game().villagers[0].look).toBeUndefined();
  });

  it('shuts when they are gone', () => {
    open({ ...his, villagers: [] });
    expect(game().panel).toBe('none');
  });
});

it('paints Richard\'s jail with a color that one picks first', () => {
  open({ panel: 'paintJail', jailPaint: { door: 30, window: null, battlements: null } });
  expect(screen.getAllByText('It is not painted yet.')).toHaveLength(2);
  expect(PAINTS.every((n) => screen.queryByRole('button', { name: COLOUR_NAMES[n] }))).toBe(true);
  expect(button('Paint the window').disabled).toBe(true);
  press(COLOUR_NAMES[24]);
  press('Paint the window');
  expect(game().jailPaint).toEqual({ door: 30, window: 24, battlements: null });
});
