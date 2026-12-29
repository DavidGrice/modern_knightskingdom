// One acts on whoever is met on the road as on anything else: looked at, in reach, by the one key; and from the saddle too.
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { peopleHere } from '@/components/fps/aimReadout';
import { begin, game } from '@/testing/session';
import { addFolk, addThing, useRoad } from '../encounters/folk';
import { ridingState } from '../riding';
import { useGameStore } from '../store/gameStore';
import { findTarget } from './findTarget';
import { performAction, type ActionCtx } from './performAction';

const AT = { x: 150, z: 150 }, take = vi.fn();
const who = { name: 'Hob', what: 'a peddler', look: { name: 'Hob', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 } };
/** what is offered to a player at AT who looks along (dx, dz) */
function offered(dx: number, dz: number) {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(AT.x, 1.6, AT.z);
  camera.lookAt(AT.x + dx, 1.4, AT.z + dz);
  camera.updateMatrixWorld(true);
  return findTarget({ camera, pos: { current: camera.position.clone() } }, game());
}
const hob = (x: number, z: number, world: string | null = null) => {
  const f = addFolk(who, { x: AT.x + x, z: AT.z + z }, world);
  f.offers = { label: 'Talk to Hob', take };
  return f;
};

beforeEach(() => {
  begin({ nodes: [], buildings: [] });
  useRoad.setState({ folk: [], things: [], talk: null });
  take.mockClear();
  return () => { ridingState.active = false; };
});

describe('whoever is met on the road', () => {
  it('is talked to when looked at in reach, by one press', () => {
    const { id } = hob(0, -2.5);
    const t = offered(0, -1)!;
    expect(t).toMatchObject({ id, kind: 'wayfarer', label: 'Talk to Hob', duration: 0, actionable: true, once: true });
    performAction({} as ActionCtx, t, game());
    expect(take).toHaveBeenCalledOnce();
    expect([offered(0, 1), offered(1, 0)]).toEqual([null, null]);
  });

  it('is left alone out of reach, in another world, or with nothing to say', () => {
    hob(0, -5);
    hob(0, -2, 'template-01');
    hob(0, -2.2).offers = undefined;
    expect(offered(0, -1)).toBeNull();
  });

  it('is talked to from the saddle, where else one gets off', () => {
    ridingState.active = true;
    hob(0, -3.5);
    expect([offered(0, -1)!.kind, offered(0, 1)!.kind]).toEqual(['wayfarer', 'dismount']);
  });

  it('a step out of reach in another world, does not send one home at a touch', () => {
    useGameStore.setState({ destination: 'template-04' });
    const home = () => { const t = offered(0, -1)!; return [t.kind, t.duration > 0]; };
    expect(home()).toEqual(['travel_return', false]);
    hob(0, -5, 'template-04');
    expect(home()).toEqual(['travel_return', true]);
  });

  it('may be a thing that lies there', () => {
    addThing({ of: [], x: AT.x, z: AT.z - 2, yaw: 0, region: null, offers: { label: 'Look into the chest', take } });
    performAction({} as ActionCtx, offered(0, -1)!, game());
    expect(take).toHaveBeenCalledOnce();
  });

  it('is named to whoever looks at them, as anybody is, in the world they are in', () => {
    hob(0, -2);
    hob(0, -2, 'template-01');
    expect(peopleHere(game()).filter((p) => p.kind === 'wayfarer').map((p) => [p.name, p.standing])).toEqual([['Hob', 'friendly']]);
  });
});

describe('what the road remembers', () => {
  it('is in the save, and is nothing in a save from before there was a road', () => {
    game().roadMet('peddler', true);
    game().roadMet('peddler', true);
    game().roadNote('kind', 4);
    game().roadNote('fed', 2);
    game().roadNote('fed', null);
    const save = JSON.parse(JSON.stringify(game().toSave())), { road, ...old } = save;
    expect(road).toMatchObject({ met: { peddler: { times: 2 } }, notes: { kind: 4 }, calm: 2 });
    expect(Object.keys(road.notes)).toEqual(['kind']);
    begin();
    expect(game().road).toEqual({ met: {}, notes: {}, calm: 0 });
    game().loadFromSave(save);
    expect(game().road).toEqual(road);
    game().loadFromSave(old);
    expect(game().road).toEqual({ met: {}, notes: {}, calm: 0 });
    game().roadMet('victim', false);
    expect(useGameStore.getState().road.calm).toBe(0);
  });
});
