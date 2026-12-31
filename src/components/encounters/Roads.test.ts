// Who is on the road is seen there: at their place, on the ground, looking the way they look, at what they are at.
import { createElement as h, useEffect } from 'react';
import { InstancedMesh, Object3D } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FigureLook } from '@/game/types';
import { addFolk, addThing, go, gesture, inTalk, removeFolk, stand, useRoad } from '@/game/encounters/folk';
import { teamBehind } from '@/game/data/merchantTeam';
import { BOUND, HANDS_UP, ON_A_SEAT } from '@/lib/rig/stances';
import { useGameStore } from '@/game/store/gameStore';
import { playerState } from '@/game/playerState';
import { begin } from '@/testing/session';
import { mountScene, type Mounted } from '@/testing/scene';
import Roads from './Roads';

const drawn = vi.hoisted(() => ({ figures: {} as Record<string, { clip: string; cue: number; loop: boolean; from?: number; timeScale?: number }>, gait: 0, arms: undefined as string | undefined, crests: {} as Record<string, string> }));
vi.mock('../character/RiggedFigure', async () => {
  const { figures } = await import('@/testing/scene');
  return { default: (props: { config: FigureLook; clip: string; cue: number; loop: boolean; from?: number; timeScale?: number; onReady: (rig: object) => void }) => {
    useEffect(() => props.onReady({ joints: { body: new Object3D().translateX(60).translateY(1).translateZ(81) } }), []); // (whoever is there can take something in hand)
    const { clip, cue, loop, from, timeScale } = props;
    drawn.figures[props.config.name] = { clip, cue, loop, from, timeScale };
    return figures.default(props);
  } };
});
vi.mock('../world/RiggedProp', () => ({ default: ({ gaitSpeed }: { gaitSpeed: number }) => { drawn.gait = gaitSpeed; return h('object3D', { name: 'team' }); } }));
vi.mock('../character/gear/held', () => ({ Armed: ({ arms, crest }: { arms: { weapon: string }; crest: string }) => { drawn.arms = arms.weapon; drawn.crests[arms.weapon] = crest; return null; } }));
vi.mock('../character/gear/Firebrand', () => ({ ByTorchlight: () => h('object3D', { name: 'by torchlight' }) }));
vi.mock('../world/PropModel', () => ({ default: ({ url }: { url: string }) => h('object3D', { name: url }) }));

const look = (name: string): FigureLook => ({ name, headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 });
const who = (name: string) => ({ name, what: '', look: look(name) });
let stage: Mounted;
const at = (name: string) => stage.scene.getObjectByName(name)!.parent!;

beforeEach(async () => {
  begin();
  useRoad.setState({ folk: [], things: [], talk: null });
  Object.assign(playerState, { x: 0, z: 0, yaw: 0 });
  stage = await mountScene(h(Roads));
  await stage.frames(1); // (the first one: nobody is there from another game)
  return () => stage.unmount();
});

describe('the people of the road', () => {
  it('stand where they are, their fronts to the player, and walk with their legs', async () => {
    await stage.change(() => { addFolk(who('Hob'), { x: 60, z: 80 }, null); });
    await stage.frames(1);
    const hob = at('Hob');
    expect([hob.position.x, hob.position.z]).toEqual([60, 80]);
    expect([Math.sin(hob.rotation.y), Math.cos(hob.rotation.y)]).toEqual([expect.closeTo(-0.6), expect.closeTo(-0.8)]);
    expect(drawn.figures.Hob.clip).toBe('anim_r_restpose');
    const [f] = useRoad.getState().folk;
    await stage.change(() => go(f, [{ x: 60, z: 100 }], 1.2));
    await stage.frames(30);
    expect(drawn.figures.Hob.clip).toBe('anim_c_walk');
    expect(hob.position.z).toBeGreaterThan(80.8);
    await stage.change(() => go(f, [{ x: 60, z: 100 }], 3.2));
    await stage.frames(5);
    expect(drawn.figures.Hob.clip).toBe('anim_c_run');
    await stage.change(() => stand(f, { clip: 'anim_r_think' }));
    await stage.frames(15);
    expect(drawn.figures.Hob.clip).toBe('anim_r_think');
  });

  it('have a light with them if they have come by the road, and put it away to sit down or to drink', async () => {
    await stage.change(() => { addFolk(who('Hob'), { x: 60, z: 80 }, null); });
    const [f] = useRoad.getState().folk, lit = () => stage.scene.getObjectsByProperty('name', 'by torchlight').length;
    await stage.frames(2);
    expect(lit()).toBe(0);
    await stage.change(() => go(f, [{ x: 60, z: 100 }], 1.2));
    await stage.frames(3);
    expect(lit()).toBe(1);
    await stage.change(() => stand(f));
    await stage.frames(3);
    expect(lit()).toBe(1);
    f.held = 'seated';
    await stage.frames(2);
    expect(lit()).toBe(0);
  });

  it('make a gesture once, and the same again as a new one', async () => {
    await stage.change(() => { addFolk(who('Maud'), { x: 60, z: 80 }, null); });
    const [f] = useRoad.getState().folk;
    await stage.change(() => gesture(f, 'anim_r_greet1', 0.5));
    await stage.frames(2);
    const first = drawn.figures.Maud;
    expect(first).toMatchObject({ clip: 'anim_r_greet1', loop: false });
    await stage.change(() => gesture(f, 'anim_r_greet1', 0.5));
    await stage.frames(2);
    expect(drawn.figures.Maud.cue).not.toBe(first.cue);
    await stage.frames(20);
    expect(drawn.figures.Maud).toMatchObject({ clip: 'anim_r_restpose', loop: true });
  });

  it('get up from where the clip does, and in the time it takes them', async () => {
    await stage.change(() => { addFolk(who('Wat'), { x: 60, z: 80 }, null); });
    const [f] = useRoad.getState().folk;
    await stage.change(() => gesture(f, 'anim_g_standfromfallbackward', 1, { from: 60, timeScale: 0.9 }));
    await stage.frames(2);
    expect(drawn.figures.Wat).toMatchObject({ from: 60, timeScale: 0.9, loop: false });
  });

  it('step up on what is low, and walk on top of it', async () => {
    useGameStore.setState({ buildings: [{ id: 'slab', type: 'gen_50_l420400', x: 60, z: 84, rot: 0, built: 1 }] });
    await stage.change(() => { addFolk(who('Hob'), { x: 60, z: 80 }, null); });
    const [f] = useRoad.getState().folk, heights: number[] = [];
    await stage.change(() => go(f, [{ x: 60, z: 90 }], 1.2));
    for (let n = 0; n < 60; n++) { await stage.frames(10); heights.push(at('Hob').position.y); }
    expect([heights[0], Math.max(...heights), heights.at(-1)]).toEqual([0, expect.closeTo(0.42, 2), 0]);
  });

  it('go straight into a building, up to the height they are to stand at there, and are on the ground again outside', async () => {
    await stage.change(() => { addFolk(who('Hob'), { x: 60, z: 80 }, null); });
    const [f] = useRoad.getState().folk;
    await stage.change(() => go(f, [{ x: 60, y: 1, z: 81 }, { x: 60, y: 3, z: 81 }], 1));
    await stage.frames(30);
    expect([at('Hob').position.y, at('Hob').position.z]).toEqual([expect.closeTo(0.7, 1), expect.closeTo(80.7, 1)]);
    await stage.frames(90);
    expect([at('Hob').position.y, at('Hob').position.z, f.doing.do]).toEqual([3, 81, 'stand']);
    await stage.change(() => go(f, [{ x: 60, z: 84 }], 1.2));
    await stage.frames(5);
    expect(at('Hob').position.y).toBeLessThan(0.1);
  });

  it('hold up their hands, or sit on a bench with their legs before them', async () => {
    await stage.change(() => {
      addFolk({ ...who('Odo'), held: 'handsUp' }, { x: 60, z: 80 }, null);
      addFolk({ ...who('Gib'), held: 'seated' }, { x: 64, z: 80 }, null);
      addFolk(who('Wat'), { x: 68, z: 80 }, null);
    });
    await stage.frames(1);
    const stance = (name: string) => stage.scene.getObjectByName(name)!.userData.stance;
    expect([stance('Odo'), stance('Gib'), stance('Wat')]).toEqual([HANDS_UP, ON_A_SEAT, null]);
    // (the soles of one who sits are off the ground by what the seat is higher than their own legs)
    expect(at('Gib').position.y - at('Wat').position.y).toBeCloseTo(0.4 - 0.32, 1);
    const [odo] = useRoad.getState().folk;
    await stage.change(() => { odo.held = undefined; });
    await stage.frames(2);
    expect(stance('Odo')).toBeNull();
  });

  it('turn to whoever talks to them and leave off what they were at, and take up what they are given', async () => {
    // (a name that nobody has who comes by of themselves: by now somebody may)
    await stage.change(() => { stand(addFolk(who('Fenn'), { x: 60, z: 80 }, null, 0), { clip: 'anim_r_search', heedless: true }); });
    const [f] = useRoad.getState().folk;
    await stage.frames(30);
    expect([drawn.figures.Fenn.clip, f.yaw, drawn.arms]).toEqual(['anim_r_search', 0, undefined]);
    Object.assign(playerState, { x: 60, z: 82 });
    await stage.frames(30);
    expect(f.yaw).toBe(0); // (heedless of whoever stands behind them)
    inTalk.with = f.id;
    f.arms = { weapon: 'sword', shield: false };
    await stage.frames(120);
    inTalk.with = null;
    expect([drawn.figures.Fenn.clip, drawn.arms]).toEqual(['anim_r_restpose', 'sword']);
    expect(Math.abs(f.yaw)).toBeGreaterThan(0.5);
    await stage.change(() => { addFolk({ ...who('Gilbert'), arms: { weapon: 'axe', shield: true }, crest: 'bull' }, { x: 64, z: 80 }, null); });
    await stage.frames(2);
    expect(drawn.crests).toMatchObject({ sword: 'lion', axe: 'bull' });
  });

  it('draw a cart after them, whose horses walk as they do', async () => {
    let f!: ReturnType<typeof addFolk>;
    await stage.change(() => {
      f = addFolk(who('Colin'), { x: 60, z: 80 }, null);
      addThing({ of: [], x: 60, z: 80, yaw: 0, region: null, team: { of: f, hooves: teamBehind(60, 80, 0, 1) } });
    });
    await stage.frames(1);
    const { position: { z } } = at('team');
    expect([drawn.gait, z < 80]).toEqual([0, true]);
    await stage.change(() => go(f, [{ x: 60, z: 100 }], 1.2));
    await stage.frames(30);
    expect(drawn.gait).toBe(1.2);
    expect(at('team').position.z).toBeGreaterThan(z + 0.8);
    await stage.change(() => removeFolk([f])); // (he has become a foe, say)
    await stage.frames(3);
    expect(drawn.gait).toBe(0);
  });

  it('walk on a rope behind the player whose prisoners they are, until he lets them go', async () => {
    const ropes = () => { const found: InstancedMesh[] = []; stage.scene.traverse((o) => { if (o instanceof InstancedMesh) found.push(o); }); return found; };
    Object.assign(playerState, { x: 60, z: 80 });
    await stage.change(() => useGameStore.setState({ prisoners: [{ id: 1, kind: 'bandit', name: 'Rafe', band: null, day: 1, jail: null }] }));
    await stage.frames(3);
    expect(stage.scene.getObjectByName('Rafe')!.userData.stance).toBe(BOUND);
    expect(ropes().map(({ visible }) => visible)).toEqual([true]);
    await stage.change(() => useGameStore.setState({ interior: 'somewhere' }));
    await stage.frames(2);
    expect(ropes().map(({ visible }) => visible)).toEqual([false]);
    await stage.change(() => useGameStore.setState({ interior: null, prisoners: [] }));
    await stage.frames(2);
    expect(ropes()).toEqual([]);
    expect(stage.scene.getObjectByName('Rafe')!.userData.stance).toBeNull();
  });

  it('stand still while the game is paused', async () => {
    await stage.change(() => { go(addFolk(who('Rolf'), { x: 60, z: 80 }, null), [{ x: 60, z: 100 }], 1.2); useGameStore.setState({ paused: true }); });
    await stage.frames(30);
    expect(useRoad.getState().folk[0].z).toBe(80);
  });
});
