// The player's picture beside how they are: what of them is in it, where they look, and that it is drawn no longer than
// something in it moves.
import { createElement as h, useLayoutEffect, type ReactNode } from 'react';
import { BoxGeometry, DirectionalLight, HemisphereLight, Mesh, type Object3D, PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';
import { combatState, useEnemyStore } from '@/game/combat';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { bareRig } from '@/testing/figure';
import { mountScene, type Mounted } from '@/testing/scene';
import { begin } from '@/testing/session';
import Portrait from './Portrait';

const { shown } = vi.hoisted(() => ({ shown: {} as {
  rig: Promise<RiggedMinifig>; look: () => void; mark: string | null; frameloop: string | undefined; asked: boolean;
} }));
vi.mock('@react-three/fiber', async (original) => {
  const { useThree, ...rest } = await original<typeof import('@react-three/fiber')>();
  return {
    ...rest,
    /** (whoever asks for a frame is noted, and gets it from the test) */
    useThree: (pick: (state: object) => unknown) => useThree((state) => pick({ ...state, invalidate: ask })),
    Canvas: ({ children, camera: { fov }, frameloop }: { children: ReactNode; camera: { fov: number }; frameloop?: string }) => {
      const camera = useThree((s) => s.camera) as PerspectiveCamera;
      useLayoutEffect(() => { camera.fov = fov; camera.updateProjectionMatrix(); }, [camera, fov]);
      shown.frameloop = frameloop;
      return children;
    },
  };
});
const ask = () => { shown.asked = true; };
vi.mock('./useRafPoll', () => ({ useRafPoll: (_: number, look: () => void) => { shown.look = look; } }));
vi.mock('@/components/ui/icons/Icon', () => ({ default: ({ name }: { name: string }) => { shown.mark = name; return null; } }));
vi.mock('@/skins/Dressed', () => ({ useSkin: () => ({ light: { above: '#112233', below: '#445566', front: '#778899', left: '#aa0000', right: '#0000aa' } }) }));
vi.mock('@/lib/minifigRig', async (original) => ({ ...(await original<object>()), assembleRiggedMinifig: () => shown.rig }));
vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);

/** whoever plays wants as little movement as can be */
let calm: boolean;
/** the picture there is just now: one at a time, for a frame is one of all that are there */
let hangs: Mounted | null = null;
const takeDown = async () => { await hangs?.unmount(); hangs = null; };
beforeEach(() => {
  calm = false;
  shown.mark = null;
  shown.asked = false;
  vi.useFakeTimers({ toFake: ['performance'] });
  vi.stubGlobal('window', { matchMedia: () => ({ matches: calm }) });
  begin();
  useEnemyStore.getState().clear();
  Object.assign(playerState, { x: 0, z: 0, yaw: 0 });
  Object.assign(combatState, { hp: 10, maxHp: 10, flash: 0 });
});
afterEach(async () => {
  await takeDown();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const seen = create(() => ({ rests: false }));
const Shown = () => h(Portrait, { rests: seen((s) => s.rests) });

/** Somebody with a thing on their head whose top is so high over the ground (metres); not a matrix of them has been worked out yet. */
function crowned(top: number): RiggedMinifig {
  const rig = bareRig(), tall = top - bareRig().joints.head.getWorldPosition(new Vector3()).y;
  rig.joints.head.add(new Mesh(new BoxGeometry(0.2, tall, 0.2).translate(0, tall / 2, 0)));
  return rig;
}

/** The picture of somebody, and the time that goes by for it: a look ten times a second, and a frame whenever one was asked for. */
async function picture(rig = bareRig()) {
  await takeDown();
  shown.rig = Promise.resolve(rig);
  seen.setState({ rests: false });
  const { scene, camera, change, frames } = hangs = await mountScene(h(Shown), { width: 120, height: 120 }), STEP = 20;
  let since = 0, at = 0;
  return {
    rig, scene, change,
    /** lets so long go by (milliseconds), and counts the frames that are drawn meanwhile */
    async pass(ms: number) {
      let drawn = 0;
      for (const end = at + ms; at < end;) {
        at += STEP;
        since += STEP;
        vi.advanceTimersByTime(STEP);
        if (at % 100 === 0) shown.look();
        if (!shown.asked) continue;
        shown.asked = false;
        await frames(1, since / 1000);
        since = 0;
        drawn++;
      }
      return drawn;
    },
    /** where a height over the ground is in the picture: from -1, its lower edge, to 1, its upper */
    high(y: number) {
      camera.updateMatrixWorld();
      return new Vector3(0, y, 0).project(camera).y;
    },
    /** which way they look, as one sees them: so far to the right, and down (radians) */
    looks() {
      rig.group.updateWorldMatrix(true, true);
      const { x, y, z } = (rig.joints.head as Object3D).getWorldDirection(new Vector3());
      return { right: Math.atan2(x, z), down: -Math.asin(y) };
    },
  };
}
const foe = (x: number, z: number, world: string | null = null) => {
  useEnemyStore.getState().spawn('bandit', x, z, false, undefined, false, false, 1, false, world);
  return useEnemyStore.getState().enemies.at(-1)!;
};

describe('what is in the picture', () => {
  it('is a mark until they are put together, and then they themselves in the light of the style', async () => {
    const { scene, rig } = await picture();
    expect([shown.mark, shown.frameloop]).toEqual(['helm', 'demand']);
    expect(rig.group.parent!.rotation.y).toBeGreaterThan(0.2); // (half turned to the middle of the window)
    expect(rig.group.parent!.parent).toBe(scene);
    const lights = scene.children.filter((it) => it instanceof HemisphereLight || it instanceof DirectionalLight);
    expect(lights.map((light) => light.color.getHexString())).toEqual(['112233', '778899', 'aa0000', '0000aa']);
    expect(lights.slice(1).map(({ position }) => Math.sign(position.x))).toEqual([-1, -1, 1]);
  });

  it('is head and shoulders: more of it only for whoever wears something high on their head, and never less', async () => {
    const plain = await picture();
    expect([plain.high(0.94), plain.high(1.96)]).toEqual([expect.closeTo(-1, 1), expect.closeTo(1, 1)]);

    const hatted = await picture(crowned(2.15));
    expect(hatted.high(2.15)).toBeGreaterThan(0.9);
    expect(hatted.high(2.15)).toBeLessThan(1);
    expect(hatted.high(0.94)).toBeCloseTo(-1, 1); // (from the chest up all the same)
    // under a helmet there is no hat to be seen
    await hatted.change(() => useGameStore.setState({ inventory: { helmet: 1 } }));
    expect(hatted.high(1.96)).toBeCloseTo(1, 1);

    await hatted.change(() => useGameStore.setState({ inventory: {} }));
    const horned = await picture(crowned(2.8));
    expect(horned.high(2.3)).toBeCloseTo(1, 1); // (of the highest only so much, or the face would be too small)
  });

  it('has them in what they wear', async () => {
    const { rig, change } = await picture();
    const { head, body } = rig.joints, chest = body.children.length;
    expect(head.getObjectByName('helmet')).toBeUndefined();
    await change(() => useGameStore.setState({ inventory: { helmet: 1, chestplate: 1 } }));
    expect([!!head.getObjectByName('helmet'), body.children.length]).toEqual([true, chest + 1]);
    await change(() => useGameStore.setState({ inventory: {} }));
    expect([!!head.getObjectByName('helmet'), body.children.length]).toEqual([false, chest]);
  });
});

describe('where they look', () => {
  /** what they do when there is nothing to do: a little to the middle of the window, straight ahead */
  const REST = { right: expect.closeTo(0.16, 2), down: expect.closeTo(0, 2) };

  it('is at whoever sees them, but for a glance aside now and then', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(1); // (the longest wait, the longest glance and the farthest)
    const { looks, pass } = await picture();
    await pass(9000);
    expect(looks()).toEqual(REST);
    await pass(1500);
    expect(looks().right).toBeCloseTo(0.16 + 0.75, 2);
    await pass(2500);
    expect(looks()).toEqual(REST);

    calm = true; // (whoever does not like what moves is spared it)
    const still = await picture();
    await still.pass(3500);
    expect(await still.pass(20_000)).toBe(0);
  });

  it('is at the nearest foe as soon as one is near, on the side he is on', async () => {
    const { looks, pass } = await picture();
    foe(0, -21); // (too far off to mind)
    foe(-3, 0, 'template-01'); // (in another world)
    await pass(1000);
    expect(looks()).toEqual(REST);
    foe(8, -8);
    await pass(1500);
    expect(looks().right).toBeCloseTo(Math.PI / 4, 2);
    const nearer = foe(-2, -4);
    foe(12, 12); // (whoever comes last is not the nearest for that)
    await pass(1500);
    expect(looks().right).toBeCloseTo(-Math.atan2(2, 4), 2);
    playerState.yaw = Math.PI / 2; // (they turn to the west, and he is on their right now)
    await pass(1500);
    expect(looks().right).toBeCloseTo(Math.PI / 2 - Math.atan2(2, 4), 2);
    nearer.mob.state = 'dying'; // (done with: on to the other, who is far behind them on the right, as far as a neck goes)
    await pass(1500);
    expect(looks().right).toBeCloseTo(0.36 + 1.1, 2);
    useEnemyStore.getState().clear();
    await pass(1500);
    expect(looks().right).toBeLessThan(1);
  });

  it('sinks to the ground with the last of their vigour', async () => {
    const { looks, pass } = await picture();
    const at = async (hp: number) => { combatState.hp = hp; await pass(1500); return looks().down; };
    expect(await at(5)).toBeCloseTo(0, 2);
    const weary = await at(2);
    expect(weary).toBeGreaterThan(0.2);
    expect(await at(0)).toBeGreaterThan(weary + 0.1);
    expect(await at(10)).toBeCloseTo(0, 2);
  });

  it('goes up at a blow, once for each', async () => {
    const { looks, pass } = await picture();
    await pass(3500);
    /** the blow, and how far their head is thrown back by it at the most */
    const blow = async (flash: number) => {
      combatState.flash = flash;
      let back = 0;
      for (let i = 0; i < 10; i++) { await pass(20); back = Math.max(back, -looks().down); }
      return back;
    };
    expect(await blow(0.55)).toBeGreaterThan(0.25);
    expect(await blow(0.3)).toBeLessThan(0.2); // (it dies away, and so does the start)
    await pass(1000);
    expect(looks().down).toBeCloseTo(0, 2);
    expect(await blow(0.55)).toBeGreaterThan(0.25);
    await pass(1000);
    combatState.flash = 0;
    await pass(200);
    calm = true;
    expect(await blow(0.55)).toBeLessThan(0.01);
  });
});

describe('a picture in which nothing moves', () => {
  it('is not drawn again, once all that is on them has come', async () => {
    calm = true;
    const { pass, change } = await picture();
    expect(await pass(3000)).toBeGreaterThan(100); // (the pictures on them come in some time after them)
    await pass(200);
    expect(await pass(5000)).toBe(0);
    await change(() => useGameStore.setState({ inventory: { helmet: 1 } }));
    expect(await pass(1000)).toBeGreaterThan(40);
    await pass(2500);
    expect(await pass(5000)).toBe(0);
    foe(6, -6);
    expect(await pass(500)).toBeGreaterThan(18); // (the head turns at every frame, not at every look about)
    await pass(1500);
    expect(await pass(5000)).toBe(0); // (they go on looking at him, without a frame)
  });

  it('nor is one that nobody sees, whatever goes on', async () => {
    const { pass, change, looks } = await picture();
    await pass(3500);
    await change(() => seen.setState({ rests: true }));
    foe(6, -6);
    combatState.flash = 0.55;
    expect(await pass(12_000)).toBe(0);
    await change(() => seen.setState({ rests: false }));
    combatState.flash = 0;
    await pass(1500);
    expect(looks().right).toBeCloseTo(Math.PI / 4, 2);
  });
});
