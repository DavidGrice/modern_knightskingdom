// @vitest-environment happy-dom
// The shield and the pictures of the great hall, for whoever stands before them: what E does there, and the page it opens.
import '@/testing/page';
import { fireEvent, render, screen } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import AbilitiesWindow from '@/components/hud/abilities/AbilitiesWindow';
import { audio } from '@/lib/audio';
import { stones } from '@/skins/brick/stones';
import { begin, game } from '@/testing/session';
import { HUNG, type HungId } from '../brickwork/hallWalls';
import { enterSpawnFor, INTERIORS } from '../data/interiors';
import { KEEP_INTERIOR, KEEP_THRONE_POS } from '../data/world';
import { FRESH_MOSAIC } from '../mosaic/mosaic';
import { PICTURE_STONES, pouredFrom } from '../mosaic/pictures';
import type { PlacedBuilding } from '../types';
import { findTarget } from './findTarget';
import { performAction, type ActionCtx } from './performAction';
import type { Target } from './types';

vi.mock('@/skins/Dressed', () => ({ default: ({ children }: { children: ReactNode }) => children, useSkin: () => ({ stones }) }));

const EYE = 1.6, ALL = pouredFrom(new Set(Array.from({ length: PICTURE_STONES }, (_, i) => i)));
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation(() => null);
  begin({ buildings: [{ id: 'k', type: 'keep', x: 0, z: 0, rot: 0, built: 1 } as PlacedBuilding], interior: 'k', mosaic: { ...FRESH_MOSAIC, made: ['bull'], poured: { lion: ALL } } });
});
afterEach(() => { vi.restoreAllMocks(); });

/** what is offered to somebody in the hall, who looks at a spot of it, both told from its middle */
function offered([x, z]: readonly [number, number], to: readonly [number, number, number]): Target {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(KEEP_INTERIOR.x + x, EYE, KEEP_INTERIOR.z + z);
  camera.lookAt(KEEP_INTERIOR.x + to[0], to[1], KEEP_INTERIOR.z + to[2]);
  camera.updateMatrixWorld(true);
  return findTarget({ camera, pos: { current: camera.position.clone() } }, game())!;
}
const before = (id: HungId, far = 5.5): Target => { const { at } = HUNG[id]; return offered([at[0] * 0.8, at[2] - Math.sign(at[2]) * far], at); };
const act = (t: Target) => performAction({ pos: { current: new THREE.Vector3() }, talkCooldown: { current: 0 } } as unknown as ActionCtx, t, game());

it('is offered by its name to whoever looks at it, and a wall without a picture is only a wall', () => {
  expect(before('lion')).toMatchObject({ id: 'lion', kind: 'hung', actionable: true, label: "Look at King Leo's Lion" });
  expect(before('keep').label).toBe('Pour stones into the Keep on the Hill');
  expect(before('bull').label).toBe("Pour stones into Cedric's Bull");
  expect(before('shield')).toMatchObject({ id: 'shield', kind: 'hung', label: 'Lay your shield' });
  expect(before('salmon').kind).toBe('interior_exit');
});

it('leaves the throne and the way out to whoever is there for those', () => {
  const throne = [0, KEEP_THRONE_POS.z - KEEP_INTERIOR.z] as const, door = enterSpawnFor(INTERIORS.keep, KEEP_INTERIOR), at = [door.x - KEEP_INTERIOR.x, door.z - KEEP_INTERIOR.z] as const;
  expect(offered([0, throne[1] - 2], HUNG.shield.at).kind).toBe('collect_taxes');
  expect(offered(at, [0, 1, throne[1]]).kind).toBe('interior_exit');
  expect(offered(at, [0, 1, -KEEP_INTERIOR.halfZ]).kind).toBe('interior_exit');
});

it('opens the abilities window on its page, and the key of that window opens it as ever', () => {
  const pageOf = () => { const { unmount } = render(createElement(AbilitiesWindow)), on = screen.getByRole('tab', { selected: true }).textContent, title = screen.getAllByRole('heading').map((it) => it.textContent).join(' | '); unmount(); return [on, title] as const; };
  act(before('bull'));
  expect(game().panel).toBe('skills');
  let [on, title] = pageOf();
  expect(on).toContain('Pictures');
  expect(title).toContain("Cedric's Bull (0 of 400)");

  act(before('shield'));
  [on] = pageOf();
  expect(on).toContain('Shield');

  act(before('bull'));
  game().setPanel('none');
  game().setPanel('skills');
  [on, title] = pageOf();
  expect(on).toContain('Shield');
});

it('goes on at the picture that one has turned to since, not at the one one stands before', () => {
  act(before('bull'));
  render(createElement(AbilitiesWindow));
  const title = () => screen.getAllByRole('heading').map((it) => it.textContent).join(' | '), tab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
  fireEvent.click(screen.getByRole('button', { name: /^The Keep on the Hill/ }));
  expect(title()).toContain('The Keep on the Hill (0 of 400)');
  tab(/Shield/);
  tab(/Pictures/);
  expect(title()).not.toContain("Cedric's Bull (0 of 400)");
});
