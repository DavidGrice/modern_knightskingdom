import { createElement, useState, type ComponentProps } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadRiggedProp } from '@/lib/propRig';
import { tall } from '@/testing/pieces';
import { mountScene, type Mounted } from '@/testing/scene';
import RiggedProp, { setPropTravel, stepGait } from './RiggedProp';

vi.mock('@/lib/propRig', () => ({ loadRiggedProp: vi.fn() }));

/** a rig as lib/propRig.ts hands one back: a group, and in it a group for each role */
function rigOf(roles: string[]) {
  const group = new THREE.Group(), parts: Record<string, THREE.Group> = {};
  for (const role of roles) {
    parts[role] = new THREE.Group();
    parts[role].userData.role = role;
    group.add(parts[role]);
  }
  return { group, parts };
}
/** the rigs there are, by asset; one that is not here has none to load */
const rigs: Record<string, ReturnType<typeof rigOf>> = {};
/** the next load is not back before this lets it come */
function slowLoad() {
  let come!: () => void;
  vi.mocked(loadRiggedProp).mockImplementationOnce((id) => new Promise((resolve) => { come = () => resolve(rigs[id] ?? null); }));
  return () => worlds[0].change(() => come());
}

type Props = ComponentProps<typeof RiggedProp>;
const worlds: Mounted[] = [];
/** a prop in a scene of its own: what is drawn of it, the part of it that plays a role, and other props for it */
async function stand(first: Props) {
  let set!: (props: Props) => void;
  function Owner() {
    const [props, setProps] = useState(first);
    set = setProps;
    return createElement(RiggedProp, props);
  }
  const world = await mountScene(createElement(Owner));
  worlds.push(world);
  return {
    drawn: () => world.scene.children[0],
    part(role: string) {
      let found: THREE.Object3D | undefined;
      world.scene.traverse((o) => { if (o.userData.role === role) found = o; });
      return found!;
    },
    change: (props: Props) => world.change(() => set(props)),
    frames: world.frames,
    unmount: world.unmount,
  };
}

/** the plain model, handed in to be drawn where there is no rig */
const STILL = createElement('object3D', { name: 'still' });

let warn: { mock: { calls: unknown[][] } };
beforeEach(() => {
  vi.mocked(loadRiggedProp).mockReset().mockImplementation(async (id) => rigs[id] ?? null);
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(async () => {
  for (const world of worlds.splice(0)) await world.unmount();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  for (const id of Object.keys(rigs)) delete rigs[id];
});

describe('a prop that has a rig', () => {
  it('draws nothing until the rig is there, then its own copy of it, placed as asked: never the fallback', async () => {
    rigs.flagged = rigOf(['flag']);
    const come = slowLoad();
    const { drawn, part } = await stand({ assetId: 'flagged', height: tall(2), position: [1, 2, 3], yaw: 0.5, scale: 2, fallback: STILL });
    expect(drawn()).toBeUndefined();
    await come();
    expect([drawn().position.toArray(), drawn().rotation.y, drawn().scale.toArray()]).toEqual([[1, 2, 3], 0.5, [2, 2, 2]]);
    // a copy: its parts are moved every frame, and two of the same prop must not move as one
    expect(part('flag')).toBeInstanceOf(THREE.Group);
    expect(part('flag')).not.toBe(rigs.flagged.parts.flag);
    expect(warn.mock.calls).toEqual([]);
  });

  it('is loaded life size, or as tall as a piece of the catalogue is said to be', async () => {
    await stand({ assetId: 'cart' });
    await stand({ assetId: 'cart', height: tall(3), fallback: null });
    expect(vi.mocked(loadRiggedProp).mock.calls).toEqual([['cart', undefined], ['cart', 3]]);
  });

  it('is handed to its owner before it is first drawn, and again when it is another', async () => {
    rigs.white = rigOf(['tail']);
    rigs.black = rigOf(['tail', 'head']);
    const onReady = vi.fn();
    const { change, part } = await stand({ assetId: 'white', onReady });
    expect(onReady.mock.calls.map(([{ parts }]) => parts)).toEqual([{ tail: part('tail') }]);
    await change({ assetId: 'white', onReady, gaitSpeed: 1 });
    expect(onReady).toHaveBeenCalledTimes(1);
    await change({ assetId: 'black', onReady });
    expect(onReady.mock.calls.slice(1).map(([{ parts }]) => parts)).toEqual([{ tail: part('tail'), head: part('head') }]);
  });
});

describe('a prop with no rig to load', () => {
  it('draws the fallback it was handed once the load has come back empty, not before', async () => {
    const come = slowLoad();
    const { drawn } = await stand({ assetId: 'rigless-with-fallback', height: tall(2), position: [1, 2, 3], fallback: STILL });
    expect(drawn()).toBeUndefined(); // not back yet: a rig may still come
    await come();
    expect([drawn().name, drawn().position.toArray()]).toEqual(['still', [0, 0, 0]]);
    expect(warn.mock.calls).toEqual([]);
  });

  it('handed no fallback draws nothing, and in development says so: once for the asset, however many stand about', async () => {
    const come = slowLoad();
    const { drawn } = await stand({ assetId: 'rigless' });
    expect(warn.mock.calls).toEqual([]); // not back yet is not the same as not there
    await come();
    expect(drawn()).toBeUndefined();
    await stand({ assetId: 'rigless' });
    expect(warn.mock.calls).toEqual([['[RiggedProp] "rigless" is NOT DRAWN: it has no rig to load, and was given no fallback to draw instead']]);
  });

  it('handed an explicit null draws nothing and says nothing: that is a caller meaning it', async () => {
    const { drawn } = await stand({ assetId: 'rigless-on-purpose', fallback: null });
    expect(drawn()).toBeUndefined();
    expect(warn.mock.calls).toEqual([]);
  });

  it('keeps quiet about it in a production build', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { drawn } = await stand({ assetId: 'rigless-in-production' });
    expect(drawn()).toBeUndefined();
    expect(warn.mock.calls).toEqual([]);
  });
});

describe('a prop that becomes another', () => {
  it('from one with no rig to one with: draws no fallback for the new one, whose load is not back, and reports only the old', async () => {
    rigs.rigged = rigOf(['flag']);
    const { change, drawn, part } = await stand({ assetId: 'none', fallback: STILL });
    expect(drawn().name).toBe('still');
    const come = slowLoad();
    await change({ assetId: 'rigged', fallback: STILL });
    expect(drawn()).toBeUndefined();
    await come();
    expect(part('flag')).toBeDefined();
    expect(warn.mock.calls).toEqual([]);

    const bare = await stand({ assetId: 'none-either' });
    await bare.change({ assetId: 'rigged' });
    expect(warn.mock.calls.map(([line]) => String(line).split('"')[1])).toEqual(['none-either']);
  });

  it('from one with a rig to one without: goes on drawing the rig it had until the new load is back, then the fallback', async () => {
    rigs.rigged = rigOf(['flag']);
    const { change, drawn, part } = await stand({ assetId: 'rigged' });
    const had = part('flag');
    const come = slowLoad();
    await change({ assetId: 'none', fallback: STILL });
    expect(part('flag')).toBe(had);
    await come();
    expect(drawn().name).toBe('still');
    expect(warn.mock.calls).toEqual([]);
  });

  it('of the same model at another height loads again: nothing is drawn until that is back', async () => {
    const { change, drawn } = await stand({ assetId: 'resized', height: tall(2) });
    expect(warn.mock.calls).toHaveLength(1);
    const come = slowLoad();
    await change({ assetId: 'resized', height: tall(3), fallback: STILL });
    expect(drawn()).toBeUndefined();
    await come();
    expect(drawn().name).toBe('still');
    await change({ assetId: 'resized', height: tall(3) });
    expect(drawn()).toBeUndefined();
    expect(warn.mock.calls).toHaveLength(1); // reported once
  });

  it('does not take the load of the one it was, however late that comes', async () => {
    rigs.first = rigOf(['flag']);
    rigs.second = rigOf(['banner']);
    const come = slowLoad();
    const { change, part } = await stand({ assetId: 'first' });
    await change({ assetId: 'second' });
    await come();
    expect([part('flag'), part('banner')]).toEqual([undefined, expect.any(THREE.Group)]);
  });

  it('or is gone before its load is back: nothing comes of that load', async () => {
    rigs.late = rigOf(['flag']);
    const come = slowLoad(), onReady = vi.fn();
    const { drawn, unmount } = await stand({ assetId: 'late', onReady });
    await unmount();
    await come();
    expect(drawn()).toBeUndefined();
    expect(onReady).not.toHaveBeenCalled();
  });
});

describe('the wheels of a prop that rolls', () => {
  it('each turn about their own axle, by the way it has come for their own size', async () => {
    rigs.cart = rigOf(['body', 'wheel_0', 'wheel_1']);
    rigs.cart.parts.wheel_0.userData = { role: 'wheel_0', axle: new THREE.Vector3(0, 0, 1), radius: 0.7 };
    rigs.cart.parts.wheel_1.userData = { role: 'wheel_1', axle: new THREE.Vector3(1, 0, 0), radius: 0.35 };
    const turned = (object: THREE.Object3D) => new THREE.Vector3(object.rotation.x, object.rotation.y, object.rotation.z).toArray().map((r) => +r.toFixed(9));
    for (const [scale, by] of [[1, 0.5], [2, 0.25]]) {
      const { frames, part } = await stand({ assetId: 'cart', buildingId: 'cart', scale });
      setPropTravel('cart', 5);
      await frames(1);
      setPropTravel('cart', 0.35);
      await frames(2); // where it is now, not that again each frame
      expect(turned(part('wheel_0'))).toEqual([0, 0, by]);
      expect(turned(part('wheel_1'))).toEqual([2 * by, 0, 0]);
      expect(turned(part('body'))).toEqual([0, 0, 0]);
    }
  });
});

/** a standalone horse's legs, as lib/propRig.ts numbers them, and the merchant's team's, as the rig lab names them */
const HORSE_LEGS = [0, 1, 2, 3].flatMap((i) => [`leg_upper#${i}`, `leg_lower#${i}`]);
const TEAM_LEGS = ['horse_L', 'horse_R'].flatMap((side) =>
  ['FL', 'FR', 'BL', 'BR'].flatMap((leg) => [`${side}_leg_${leg}_upper`, `${side}_leg_${leg}_lower`]));

describe('a horse that walks', () => {
  /** the merchant's team and a horse by itself, a second on at `gaitSpeed`, their clocks begun together */
  async function aSecondOn(gaitSpeed: number) {
    vi.spyOn(Math, 'random').mockReturnValue(0); // every clock starts at 0
    rigs.team = rigOf([...TEAM_LEGS, 'horse_L_tail', 'horse_R_tail']);
    rigs.horse = rigOf([...HORSE_LEGS, 'tail']);
    const team = await stand({ assetId: 'team', gaitSpeed }), horse = await stand({ assetId: 'horse', gaitSpeed });
    await team.frames(64, 1 / 64);
    await horse.frames(64, 1 / 64);
    return { team, horse };
  }

  it("steps in the merchant's team at the cadence of a horse by itself, at the same speed: one gait clock, moved on once a frame", async () => {
    const { team, horse } = await aSecondOn(1.4);
    // a second at 1.4 m/s: the clock at 2.2 + 1.4 x 1.8 = 4.72 rad, an upper leg swung sin(4.72) x 0.55 — not 9.44 rad,
    // where the team's own block moved it on again after the standalone horse's block
    expect(team.part('horse_L_leg_FL_upper').rotation.x).toBeCloseTo(Math.sin(4.72) * 0.55, 12);
    // each of the team's legs as the standalone horse's on the same diagonal: FL with the front-left (#0), FR with the
    // front-right (#1), BL with the back-left (#2), BR with the back-right (#3)
    for (const side of ['horse_L', 'horse_R']) {
      for (const [leg, i] of [['FL', 0], ['FR', 1], ['BL', 2], ['BR', 3]] as const) {
        for (const half of ['upper', 'lower']) {
          expect([side, leg, half, team.part(`${side}_leg_${leg}_${half}`).rotation.x])
            .toEqual([side, leg, half, horse.part(`leg_${half}#${i}`).rotation.x]);
        }
      }
    }
  });

  it("swishes each of the team's tails as a horse by itself swishes its own, the right one a beat ahead", async () => {
    for (const gaitSpeed of [0, 1.4]) {
      const { team, horse } = await aSecondOn(gaitSpeed);
      // a second on: sin(2.4) x 0.3 about its own y, and the right one sin(2.4 + 1.3) x 0.3 — never swung as a leg
      const [left, right] = [team.part('horse_L_tail'), team.part('horse_R_tail')];
      expect(left.rotation.y).toBeCloseTo(Math.sin(2.4) * 0.3, 12);
      expect(left.rotation.y).toBe(horse.part('tail').rotation.y);
      expect(right.rotation.y).toBeCloseTo(Math.sin(2.4 + 1.3) * 0.3, 12);
      for (const tail of [left, right]) expect(tail.rotation.x).toBeCloseTo(0, 12);
    }
  });
});

describe('stepGait', () => {
  const parts = (roles: string[]) => rigOf(roles).parts;
  it('moves a walk cycle on by as much a frame for a team as for a standalone horse, faster as it moves faster', () => {
    for (const gaitSpeed of [0, 0.9, 1.4]) {
      const once = 0.5 + 0.1 * (2.2 + gaitSpeed * 1.8);
      expect(stepGait(0.5, 0.1, gaitSpeed, parts(TEAM_LEGS))).toBeCloseTo(once, 12);
      expect(stepGait(0.5, 0.1, gaitSpeed, parts(HORSE_LEGS))).toBeCloseTo(once, 12);
    }
  });

  it('moves a prop with no legs on only while it moves', () => {
    expect(stepGait(0.5, 0.1, 0, parts(['flag']))).toBe(0.5);
    expect(stepGait(0.5, 0.1, 1, parts(['flag']))).toBeCloseTo(0.5 + 0.1 * 4, 12);
  });
});
