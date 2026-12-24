import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// G-14b · Challenge VI's parts where they are wired into the game: the one line in each component that hands what
// campaign6.test.ts tests on to the frame, the scene or the screen — the knighted player stood on the hill, the King
// drawn for him, Richard's free jail placed with an empty satchel, its price on the bar, its ring drawn again, its door,
// Cedric's hands held up, and the voice's end against the pause menu.
//
// The components are called as plain functions (Enemies.test.ts's way): a slot per hook and instance, a frame loop
// collected instead of subscribed, a store's hook read without React, and whatever is drawn through is a name.
type Frame = (state: unknown, dt: number) => void;
const H = vi.hoisted(() => ({
  inst: null as null | { slots: unknown[]; i: number; frames: Frame[] },
  camera: null as unknown,
}));
vi.mock('react', async (original) => {
  const slot = <T,>(make: () => T): [T, number] => {
    const c = H.inst!;
    const i = c.i++;
    if (!(i in c.slots)) c.slots[i] = make();
    return [c.slots[i] as T, i];
  };
  return {
    ...(await original<typeof import('react')>()),
    useState: (init: unknown) => {
      const c = H.inst!;
      const [value, i] = slot(() => (typeof init === 'function' ? init() : init));
      return [value, (next: unknown) => { c.slots[i] = typeof next === 'function' ? (next as (v: unknown) => unknown)(c.slots[i]) : next; }];
    },
    useRef: (value: unknown) => slot(() => ({ current: value }))[0],
    useMemo: (make: () => unknown) => make(),
    useEffect: () => {},
  };
});
vi.mock('zustand', async () => {
  const { createStore } = await import('zustand/vanilla');
  const bind = (init: never) => {
    const api = createStore(init);
    return Object.assign((select: (s: unknown) => unknown = (s) => s) => select(api.getState()), api);
  };
  return { create: (init?: never) => (init ? bind(init) : bind) };
});
vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: Frame) => { H.inst!.frames.push(cb); },
  useThree: (pick: (s: unknown) => unknown) => pick({ camera: H.camera, gl: { domElement: {} }, scene: null }),
  createPortal: (child: unknown) => child, // (drawn where it is asked for: the King's sword)
}));
vi.mock('@react-three/drei', () => ({ OrthographicCamera: 'OrthographicCamera' }));
vi.mock('@/components/character/RiggedFigure', () => ({ default: 'RiggedFigure', useIdleFidget: () => ({}) }));
vi.mock('@/components/world/WorkshopBench', () => ({ ModuleView: 'ModuleView' }));
vi.mock('@/components/build/BuildGhost', () => ({ default: 'BuildGhost' }));
vi.mock('@/components/build/useBuildCamera', async (original) => ({
  ...(await original<typeof import('@/components/build/useBuildCamera')>()), useBuildCamera: () => ({ camRef: {}, center: { current: { x: 0, z: 0 } }, zoom: 1, setAzQuarter: () => {} }),
}));
vi.mock('@/components/build/useBuildHotkeys', () => ({ useBuildHotkeys: () => {} }));
// the player's frame: his input and what is read off the screen are the browser's
vi.mock('@/components/fps/input/usePointerLock', () => ({ usePointerLock: () => {} }));
vi.mock('@/components/fps/input/usePlayerInput', () => ({ usePlayerInput: () => ({ keys: { current: {} }, pad: { current: {} } }) }));
vi.mock('@/components/fps/input/pads', () => ({ pollPads: () => {} }));
vi.mock('@/components/fps/aimReadout', () => ({ readAim: () => {}, pinNameplate: () => {} }));

import PlayerController from '@/components/fps/PlayerController';
import Npc, { DestinationCourtNpcs } from '@/components/world/Npc';
import BuildController from '@/components/build/BuildController';
import { buildArea, within } from '@/components/build/useBuildCamera';
import BuildBar from '@/components/hud/BuildBar';
import { HeldSword } from '@/components/character/Equipment';
import CampaignObjective from '@/components/hud/CampaignObjective';
import ChallengeRunner from '@/components/combat/ChallengeRunner';
import JailModel from '@/components/world/JailModel';
import { audio } from '@/lib/audio';
import { useGameStore } from './store/gameStore';
import { paletteColor } from '@/lib/minifig';
import type { ModulePlan } from '@/lib/setBuild';
import { CAMPAIGN, CAMPAIGN_BEATS, JAIL_UNLOCK, PLAYER_JAIL } from './data/campaign';
import { JAIL_PAINTED } from './data/jailSet';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { EYE_HEIGHT, NPC_KING } from './data/world';
import { campaignRun } from './campaign';
import { clearMarch, marchState } from './campaignMarch';
import { playerState, resetPlayerState } from './playerState';
import { mountedRegion, mountedRoot } from './templateGround';
import type { PlacedBuilding } from './types';

const HERO = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const VI = 'challenge-6';
const V = 'challenge-5';
const BEATS = CAMPAIGN_BEATS[VI];
const O = WORLD_DESTINATION_BY_ID[VI].origin;
const waitBeat = (key: string) => BEATS.findIndex((b) => 'wait' in b && key in b.wait);
const BUILD = CAMPAIGN[VI].steps.flatMap((s) => (s.trigger && 'build' in s.trigger ? [s.trigger] : []))[0];
const SITE = { x: O.x + BUILD.site!.x, z: O.z + BUILD.site!.z };
const jail = (over: Partial<PlacedBuilding> = {}): PlacedBuilding =>
  ({ id: 'jail', type: PLAYER_JAIL, x: SITE.x, z: SITE.z, y: 0, rot: 0, built: 1, world: VI, ...over });

interface El { type: unknown; props: Record<string, unknown> & { children?: unknown }; key?: string; ref?: unknown }
/** every element under one, itself included */
function all(node: unknown): El[] {
  if (Array.isArray(node)) return node.flatMap(all);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const el = node as El;
  return [el, ...all(el.props.children)];
}
/** one instance of a component: `render()` calls it (again); `frame(dt)` runs the frame loops it last handed over */
function instance<P extends object>(component: (props: P) => unknown, props: P = {} as P) {
  const inst = { slots: [] as unknown[], i: 0, frames: [] as Frame[] };
  return {
    slots: inst.slots,
    render: (): El[] => {
      H.inst = inst;
      inst.i = 0;
      inst.frames = [];
      try { return all(component(props)); } finally { H.inst = null; }
    },
    frame: (dt = 1 / 64) => inst.frames.forEach((f) => f({}, dt)),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  game().newGame(HERO);
  useGameStore.setState({ nodes: [], notify: () => {} } as never);
  Object.assign(campaignRun, { ground: null, beat: -1, asked: false, said: false, failed: false });
  clearMarch();
  H.camera = new THREE.PerspectiveCamera();
  return () => {
    vi.runAllTimers();
    useGameStore.setState({ ceremony: null });
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetPlayerState();
    mountedRoot.current = null;
    mountedRegion.current = null;
  };
});

describe('a knighting', () => {
  it('the player\'s own frame stands him before the King, on the hill', () => {
    const hill = new THREE.Mesh(new THREE.BoxGeometry(50, 2, 50), new THREE.MeshBasicMaterial());
    hill.position.set(NPC_KING.x, 14.3, NPC_KING.z); // its top at 15.3
    hill.updateMatrixWorld(true);
    const player = instance(PlayerController);
    player.render();
    game().beginCeremony('Knight');
    mountedRoot.current = hill;
    mountedRegion.current = 'template-01';
    player.frame();
    player.frame();
    expect([playerState.x, +playerState.y.toFixed(3), +playerState.z.toFixed(3)]).toEqual([NPC_KING.x, 15.3, +(NPC_KING.z - 2.4).toFixed(3)]);
    expect((H.camera as THREE.Camera).position.y).toBeGreaterThan(15.3 + EYE_HEIGHT / 2);
  });

  it('the King is drawn for it, though he has not received the player yet — not before, and after until the player leaves him', () => {
    const dest = WORLD_DESTINATION_BY_ID['template-01'];
    const scoped = instance(DestinationCourtNpcs, { dest });
    const unscoped = instance(Npc);
    /** the court members drawn at the King's castle, by whichever of the two draws them there */
    const drawn = () => [...scoped.render(), ...unscoped.render()].flatMap((e) => (e.props.def ? [(e.props.def as { id: string }).id] : []));
    useGameStore.setState({ destination: 'template-01' });
    expect(drawn()).not.toContain('king');
    game().beginCeremony('Knight');
    expect(drawn()).toContain('king');
    vi.advanceTimersByTime(5200);
    expect(drawn()).toContain('king'); // (gone as it ended, he vanished before the man he had just knighted)
    useGameStore.setState({ destination: null });
    expect(drawn()).not.toContain('king');
    useGameStore.setState({ destination: 'template-01' });
    expect(drawn()).not.toContain('king'); // another visit: as ever
  });

  it('he draws his sword to knight the player — out once his hand is behind him — and has it in hand until he stands at rest again', () => {
    useGameStore.setState({ destination: 'template-01' });
    game().pokeNpc('king', 'anim_r_congratulate'); // the last knighting's: he does not begin this one by it
    game().beginCeremony('Knight');
    const scoped = instance(DestinationCourtNpcs, { dest: WORLD_DESTINATION_BY_ID['template-01'] });
    const el = scoped.render().find((e) => (e.props.def as { id?: string } | undefined)?.id === 'king')!;
    const king = instance(el.type as (props: object) => unknown, el.props);
    const figure = () => king.render().find((e) => e.type === 'RiggedFigure')!;
    const group = king.render().find((e) => e.type === 'group' && e.props.ref)!;
    (group.props.ref as { current: unknown }).current = new THREE.Group();
    (figure().props.onReady as (rig: unknown) => void)({ joints: { rightarm: new THREE.Group() } });
    const sword = () => king.render().find((e) => e.type === 'group' && all(e.props.children).some((c) => c.type === HeldSword) && 'visible' in e.props)!.props.visible;
    const frames = (seconds: number) => { for (let t = 0; t < seconds; t += 1 / 32) { king.render(); king.frame(1 / 32); } };
    frames(0.1);
    const seen = [sword()];
    vi.advanceTimersByTime(600); // the gesture begun
    frames(0.5);
    seen.push(sword());
    frames(0.3); // his hand behind him
    seen.push(sword());
    vi.advanceTimersByTime(2000); // the congratulation
    frames(0.5);
    seen.push(sword());
    (figure().props.onClipEnd as () => void)();
    frames(0.1);
    seen.push(sword());
    expect(seen).toEqual([false, false, true, true, false]);
  });
});

describe('Richard\'s gift', () => {
  const asked = (over = {}) => useGameStore.setState({
    destination: VI, campaign: { [VI]: waitBeat('build') }, unlocks: [JAIL_UNLOCK], inventory: {}, buildings: [], ...over,
  });

  it('in the build view, with an empty satchel: the ghost good on the ring and the piece placed there, bad off it', () => {
    asked({ claimedWorlds: { [VI]: { x: SITE.x, z: SITE.z, groundY: 0 } }, buildMode: true, buildSelection: PLAYER_JAIL });
    const view = instance(BuildController);
    /** the mouse at a spot of the ground, then held there for a second */
    const hold = (x: number, z: number) => {
      const ground = () => view.render().find((e) => e.props.onPointerMove)!.props as Record<string, (e: unknown) => void>;
      ground().onPointerMove({ point: new THREE.Vector3(x, 0, z) });
      ground().onPointerDown({ button: 0, stopPropagation: () => {}, point: new THREE.Vector3(x, 0, z) });
      const { valid } = view.render().find((e) => e.type === 'BuildGhost')!.props;
      for (let i = 0; i < 64; i++) { view.frame(); view.render(); }
      ground().onPointerLeave({});
      return valid;
    };
    expect([hold(SITE.x + 10, SITE.z), game().buildings]).toEqual([false, []]);
    expect(hold(SITE.x, SITE.z)).toBe(true);
    expect(game().buildings).toMatchObject([{ type: PLAYER_JAIL, gift: true, world: VI }]);
  });

  it('in the build view the mouse reaches the ring however far off the ground was claimed', () => {
    /** the ground the mouse is taken over, as a box */
    const taken = () => {
      const plane = instance(BuildController).render().find((e) => e.props.onPointerMove)!;
      const [x, , z] = plane.props.position as number[];
      const [w, d] = all(plane.props.children).find((e) => e.type === 'planeGeometry')!.props.args as number[];
      return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 };
    };
    const claim = { x: O.x - 30, z: O.z + 230, groundY: 0 }; // the far end of the ground: 318 m from the ring
    asked({ claimedWorlds: { [VI]: claim }, buildMode: true, buildSelection: PLAYER_JAIL });
    const box = taken();
    for (const p of [SITE, claim]) expect([p.x > box.minX + 50, p.x < box.maxX - 50, p.z > box.minZ + 50, p.z < box.maxZ - 50]).toEqual([true, true, true, true]);
    // nothing marked: about the claim alone, as ever
    useGameStore.setState({ campaign: { [VI]: BEATS.length } });
    expect(taken()).toEqual({ minX: claim.x - 200, maxX: claim.x + 200, minZ: claim.z - 200, maxZ: claim.z + 200 });
    // and the camera, which opens over the player and pans: at the ring for one who stands there
    const at = { x: SITE.x + 3, z: SITE.z - 2 };
    expect(within(buildArea(claim, SITE), 26, at.x, at.z)).toEqual(at);
    expect(within(buildArea(claim, null), 26, at.x, at.z)).toEqual({ x: claim.x + 26, z: claim.z - 26 });
  });

  it('on the bar: "free there", to be taken with nothing; its price again once he has it', () => {
    const tile = () => {
      const bar = instance(BuildBar);
      const search = bar.render().find((e) => e.props.className === 'build-search')!;
      (search.props.onChange as (e: unknown) => void)({ target: { value: "Richard's Jail" } });
      const at = bar.render().find((e) => /^build-item/.test(String(e.props.className)) && e.props.title === "Richard's Jail")!;
      const words = all(at).flatMap((e) => [e.props.children].flat()).filter((c) => typeof c === 'string');
      return [String(at.props.className).includes('unaffordable'), words.includes('free there')];
    };
    asked();
    const free = tile();
    asked({ buildings: [jail({ gift: true, x: SITE.x - 10 })] });
    expect([free, tile()[1]]).toEqual([[false, true], false]);
  });

  it('its ring: drawn while the jail is asked for, gone as it stands, and drawn again for one taken down in the march', () => {
    const runner = instance(ChallengeRunner);
    const ring = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    const mark = runner.render().find((e) => e.type === 'mesh' && !e.key && e.props.ref)!;
    (mark.props.ref as { current: unknown }).current = ring;
    const drawn = () => { runner.frame(); return ring.visible; };
    asked();
    const seen = [drawn()];
    useGameStore.setState({ buildings: [jail()], campaign: { [VI]: waitBeat('jailed') } });
    seen.push(drawn());
    useGameStore.setState({ buildings: [] });
    seen.push(drawn());
    expect(seen).toEqual([true, false, true]);
    expect([ring.position.x, ring.position.z]).toEqual([SITE.x, SITE.z]);
  });
});

describe('the words over the scene', () => {
  it('to raise the jail; to stand clear as Cedric is marched to it; to raise it, again, when it is taken down', () => {
    const told = () => instance(CampaignObjective).render()
      .flatMap((e) => [e.props.children].flat()).filter((c) => typeof c === 'string').join('').replace(/^.* · /, '');
    useGameStore.setState({ destination: VI, campaign: { [VI]: waitBeat('build') }, buildings: [] });
    const raise = told();
    useGameStore.setState({ buildings: [jail()], campaign: { [VI]: waitBeat('jailed') } });
    const clear = told();
    useGameStore.setState({ buildings: [] });
    expect([raise.slice(0, 20), clear.slice(0, 14), told()]).toEqual(['Raise Richard\'s Jail', 'Princess Storm', raise]);
  });
});

describe('the jail drawn', () => {
  /** how many pieces of each module are laid, the modules with nothing laid left out, and whether one flashes */
  const laid = (props: Parameters<typeof JailModel>[0]) => {
    const views = instance(JailModel, props).render().filter((e) => e.type === 'ModuleView');
    return { whole: views.every((v) => v.props.upto === Infinity), ghost: views.some((v) => v.props.ghost) };
  };
  /** its battlements, after a frame */
  const crowned = (props: Parameters<typeof JailModel>[0]) => {
    const model = instance(JailModel, props);
    const groups = model.render().filter((e) => typeof e.props.ref === 'function').map((e) => {
      const g = new THREE.Group();
      (e.props.ref as (g: THREE.Group) => void)(g);
      return g;
    });
    model.frame();
    return [groups.length, groups.filter((g) => g.visible).length];
  };

  it('the player\'s own is finished wherever he raises it — at Challenge Ground V too, its own jail half built or not begun', () => {
    for (const campaign of [{}, { [V]: 14 }, { [VI]: BEATS.length }] as Record<string, number>[]) {
      useGameStore.setState({ campaign });
      for (const world of [null, V, VI]) {
        const props = { world, piece: jail({ world }) };
        expect([laid(props), crowned(props)], `${world}`).toEqual([{ whole: true, ghost: false }, [6, 6]]);
      }
    }
    // Richard's, there, as far on as his challenge is
    useGameStore.setState({ campaign: { [V]: 14 } });
    expect([laid({ world: V }), crowned({ world: V })]).toEqual([{ whole: false, ghost: true }, [6, 0]]);
  });

  it('in the colours the player painted it in, his own and Richard\'s at Ground V: the door, the window, the battlements, and nothing else', () => {
    const palette = Array.from({ length: 256 }, (_, i): [number, number, number] => [i, 255 - i, 7]);
    useGameStore.setState({ jailPaint: { door: 22, window: 26, battlements: 30 }, campaign: { [V]: CAMPAIGN_BEATS[V].length } });
    for (const props of [{ world: null, piece: jail({ world: null }) }, { world: V }]) {
      const model = instance(JailModel, props);
      model.render();
      model.slots[0] = palette; // its first state: the palette, loaded
      const painted = new Map<string, string>();
      for (const view of model.render().filter((e) => e.type === 'ModuleView')) {
        const paint = (view.props.paint ?? {}) as Record<string, THREE.Color>;
        for (const { name } of (view.props.module as ModulePlan).steps) if (paint[name]) painted.set(name, paint[name].getHexString());
      }
      const want = ([['door', 22], ['window', 26], ['battlements', 30]] as const)
        .flatMap(([part, swatch]) => JAIL_PAINTED[part].map((name) => [name, paletteColor(palette, swatch).getHexString()] as const));
      expect([...painted].sort()).toEqual(want.sort());
    }
  });

  it('its door swings as the march has it', () => {
    const model = instance(JailModel, { world: VI, piece: jail() });
    const leaf = new THREE.Group();
    (model.render().find((e) => e.type === 'group' && e.props.ref && typeof e.props.ref === 'object')!.props.ref as { current: unknown }).current = leaf;
    const turned = () => { model.frame(); return Math.abs(leaf.rotation.y); };
    const shut = turned();
    Object.assign(marchState, { ground: VI, jail: 'jail', t: 4 });
    expect([shut, turned()]).toEqual([0, expect.closeTo(1.75)]);
  });
});

describe('Cedric marched', () => {
  it('has his hands up whatever his clip does with his arms; a figure not asked to, its clip\'s', async () => {
    const { default: RiggedFigure } = await vi.importActual<typeof import('@/components/character/RiggedFigure')>('@/components/character/RiggedFigure');
    const arms = (handsUp: boolean) => {
      const joints = { leftarm: new THREE.Group(), rightarm: new THREE.Group() };
      const clip = () => { for (const arm of Object.values(joints)) arm.rotation.set(0.3, 0, 0); };
      const figure = instance(RiggedFigure, { config: HERO, clip: 'anim_c_walk', handsUp, lodExempt: true });
      figure.slots[0] = { group: new THREE.Group(), joints, animator: { current: 'anim_c_walk', update: clip } }; // his rig, loaded
      figure.render();
      figure.frame();
      return Object.values(joints).map((arm) => arm.rotation.x);
    };
    expect([arms(true), arms(false)]).toEqual([[-2, -2], [0.3, 0.3]]);
  });
});

describe('the voice\'s end', () => {
  it('under the pause menu starts no ceremony: the runner\'s frame does, once the game goes on', () => {
    let end: (() => void) | undefined;
    vi.mocked(audio.playVoice).mockImplementation(((_n: string, _v: number, onEnd: () => void) => { end = onEnd; }) as never);
    useGameStore.setState({ destination: VI, campaign: { [VI]: BEATS.length - 1 }, buildings: [jail()] });
    const runner = instance(ChallengeRunner);
    runner.render();
    runner.frame();
    useGameStore.setState({ paused: true });
    end!();
    runner.frame();
    expect([game().ceremony, game().destination]).toEqual([null, VI]);
    useGameStore.setState({ paused: false });
    runner.frame();
    expect([game().ceremony, game().destination]).toEqual([{ title: "Knight of Leo's Court" }, 'template-01']);
  });
});
