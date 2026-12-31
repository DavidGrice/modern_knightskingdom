// Whoever the player jousts against, as he is seen: on his horse, where the joust has him, and on his back beside it.
import { createElement as h } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('./RiggedProp', () => ({ default: ({ assetId, gaitSpeed }: { assetId: string; gaitSpeed: number }) => h('object3D', { name: assetId, userData: { gaitSpeed } }) }));
vi.mock('@/lib/rig/clips', async (original) => ({ ...(await original<object>()), preloadClip() {} }));

import { LISTS_WAITING } from '@/game/data/dressing';
import { RICHARD, RIVALS } from '@/game/data/tilt';
import { EAST, figureTurn } from '@/game/facing';
import { mountGround, unmountGround } from '@/game/ground';
import { SADDLE_Y } from '@/lib/horses';
import { COUCHED } from '@/lib/rig/stances';
import { LISTS, LISTS_WORLD } from '@/game/tilt/grounds';
import { rider } from '@/game/tilt/lists';
import { useLists } from '@/game/tilt/now';
import { useGameStore } from '@/game/store/gameStore';
import { meetAt } from '@/game/tilt/course';
import { plate } from '@/testing/ground';
import { jousting } from '@/testing/joust';
import { mountScene, type Mounted } from '@/testing/scene';
import Lists from './Lists';

let world: Mounted;
beforeEach(async () => {
  mountGround(LISTS_WORLD, plate(LISTS.x, 3, LISTS.z, 60));
  world = await mountScene(h(Lists));
});
afterEach(async () => {
  await world.unmount();
  useLists.setState({ joust: null });
  unmountGround();
});
const man = () => world.scene.getObjectByName(RICHARD.look.name)!, horse = () => world.scene.getObjectByName(RICHARD.horse)!;
const at = ({ x, z }: { x: number; z: number }, up = 0) => [expect.closeTo(x, 9), expect.closeTo(3 + up, 6), expect.closeTo(z, 9)];

it('is there for the joust alone, and sits in the saddle with his lance under his arm, the way his horse goes', async () => {
  expect(world.scene.children).toHaveLength(0);
  let joust!: ReturnType<typeof jousting>;
  await world.change(() => { joust = jousting(); });
  for (const [part, seconds, gait] of [['ready', 1, 0], ['rides', 1.8, 8], ['rides', 6, 2]] as const) {
    Object.assign(joust.tilt, { part, at: seconds });
    await world.frames(2);
    const where = rider(joust.tilt, 'his');
    expect(horse().parent!.position.toArray()).toEqual(at(where));
    expect(man().parent!.position.toArray()).toEqual(at(where, SADDLE_Y));
    expect([horse().parent!.rotation.y, man().parent!.rotation.y]).toEqual([figureTurn(where.yaw), figureTurn(where.yaw)]);
    expect([man().userData.stance, man().userData.lodExempt]).toEqual([COUCHED, true]);
    expect(Math.abs(horse().userData.gaitSpeed - gait), `${part}, ${seconds} s`).toBeLessThanOrEqual(1);
  }
  await world.change(() => { useLists.setState({ joust: null }); });
  expect(world.scene.children).toHaveLength(0);
});

it('falls off over the tail of his horse when he is hit squarely, and lies there, while the horse runs on', async () => {
  let joust!: ReturnType<typeof jousting>;
  await world.change(() => { joust = jousting(); });
  const { tilt } = joust, when = meetAt(...tilt.tops);
  Object.assign(tilt, { part: 'rides', at: when, met: { mine: 'square', his: 'miss' } });
  const from = rider(tilt, 'his');
  let last = Infinity;
  for (let i = 0; i < 60; i++) {
    tilt.at += 1 / 30;
    await world.frames(1);
    const { y } = man().parent!.position;
    expect(y).toBeLessThanOrEqual(last);
    last = y;
  }
  expect(last).toBeCloseTo(3, 6);
  expect([man().userData.clip, man().userData.stance]).toEqual(['anim_g_fallbackwardwithshield', null]);
  // (the horse goes on, and he is behind where he sat, and on his own side of the rail)
  const { x, z } = man().parent!.position, ahead = -Math.cos(from.yaw);
  expect([(z - from.z) * ahead < -1, Math.abs(x - from.x) < 1e-6, (horse().parent!.position.z - from.z) * ahead > 8]).toEqual([true, true, true]);
});

it('has the horses of those who wait to ride beside them, on the ground, though that comes later than they do', async () => {
  useGameStore.setState({ destination: LISTS_WORLD });
  unmountGround();
  await world.change(() => { useLists.setState({ waiting: RIVALS }); });
  await world.change(() => { mountGround(LISTS_WORLD, plate(LISTS.x, 3, LISTS.z, 60)); });
  await world.frames(2);
  RIVALS.forEach(({ horse: name }, i) => {
    const { x, z } = LISTS_WAITING[i].horse, stand = world.scene.getObjectByName(name)!.parent!;
    expect([stand.position.toArray(), stand.rotation.y]).toEqual([at({ x: LISTS.x + x, z: LISTS.z + z }), figureTurn(EAST)]);
  });
  await world.change(() => { useLists.setState({ waiting: [RIVALS[1]] }); });
  expect(RIVALS.map(({ horse: name }) => !!world.scene.getObjectByName(name))).toEqual([false, true]);
  await world.change(() => { useLists.setState({ waiting: [] }); });
  useGameStore.setState({ destination: null });
});
