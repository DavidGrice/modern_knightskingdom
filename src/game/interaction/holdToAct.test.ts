import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { Target } from './types';

// G-12b · a completed hold whose control is still down fires no instant act. At a destination the last swing of a site
// (Challenge II's wall, a Build Race piece) leaves only the ground's instant "Return home" in front of the player, and a
// gamepad's or touch screen's interact button — which builds there, and which isDown reads too — was still down: the
// player was sent home the moment the wall stood. findTarget and performAction are stood in for, so the frames are the
// targets a real site gives (its construct holds, then the way home) and the acts are only recorded.
let next: Target | null = null;
const acted: string[] = [];
vi.mock('./findTarget', () => ({ findTarget: () => next }));
vi.mock('./performAction', () => ({ performAction: (_ctx: unknown, t: Target) => { acted.push(t.kind); } }));
vi.mock('@/game/store/appStore', () => ({ useAppStore: { getState: () => ({ settings: { inputMode: 'auto' } }) } }));
vi.mock('@/game/inputMode', () => ({ resolveInputDevice: () => 'keyboard', interactLabel: () => 'E', clickHoldLabel: () => 'Click' }));
vi.mock('@/game/combat', () => ({ combatState: { lmbDown: false }, CLICK_HELD_TARGET_KINDS: new Set(['construct', 'tree', 'rock', 'fishing', 'herb']) }));

const { dropHold, holdToAct } = await import('./holdToAct');

const SITE: Target = { id: 'b7', kind: 'construct', duration: 0.9, actionable: true, label: 'Build the Challenge Wall (90%)' };
const HOME: Target = { id: 'travel_return', kind: 'travel_return', duration: 0, actionable: true, label: 'Return home' };
const NEXT_SITE: Target = { ...SITE, id: 'b8', label: 'Build the Challenge Wall (0%)' };
// a finished door or gate is held to be worked (findTarget: 0.4-1.2 s), so the old same-spot rule is what stops it
const DOOR: Target = { id: 'b7', kind: 'gate', duration: 0.5, actionable: true, label: 'Open the gate' };
// a ripe farm plot is harvested with a held E, and the same plot, the same kind, then offers its planting at once
const HARVEST: Target = { id: 'fp1', kind: 'plot', duration: 1.0, actionable: true, label: 'Harvest wheat' };
const PLANT: Target = { id: 'fp1', kind: 'plot', duration: 0, actionable: true, label: 'Plant wheat' };
// Challenge I's drawbridge, held with E (not a click-held kind)
const GATE: Target = { id: 'drawbridge', kind: 'campaign_gate', duration: 1.2, actionable: true, label: 'Open the drawbridge' };

const setPrompt = vi.fn();
const st = { setTargetKind: () => {}, setPrompt, setActionProgress: () => {}, prompt: null, actionProgress: null, activeInputDevice: 'keyboard' } as never;
let pad: Record<string, boolean>;
let keys: Record<string, boolean>;
let ctx: Parameters<typeof holdToAct>[0];
const frame = (t: Target | null) => { next = t; holdToAct(ctx, st, 1 / 60); };
const frames = (t: Target | null, n: number) => { for (let i = 0; i < n; i++) frame(t); };

beforeEach(() => {
  acted.length = 0;
  pad = {};
  keys = {};
  const ref = <T,>(current: T) => ({ current });
  ctx = {
    camera: new THREE.PerspectiveCamera(), pos: ref(new THREE.Vector3()), kb: { interact: 'KeyE' },
    isDown: (code: string) => !!keys[code] || !!pad[code], pad: ref(pad), talkCooldown: ref(0),
    holdTarget: ref<string | null>(null), holdTime: ref(0), holdJustCompletedId: ref<string | null>(null),
    holdJustCompletedKind: ref<string | null>(null), pressable: ref<string | null>(null), grounded: ref(true), vel: ref(new THREE.Vector3()), yaw: ref(0),
  };
});

describe('a completed hold, its control still down', () => {
  it('the last swing of a site at a destination, the pad\'s interact still held: no way home until it is let go and pressed again', () => {
    pad.KeyE = true;
    frames(SITE, 60); // 1 s: the hold completes once (0.9 s) — the wall stands
    expect(acted).toEqual(['construct']);
    frames(HOME, 120); // what the finished wall leaves in front of him, the button still down for 2 s
    expect(acted).toEqual(['construct']);
    pad.KeyE = false;
    frames(HOME, 2);
    expect(acted).toEqual(['construct']);
    pad.KeyE = true;
    frame(HOME); // a fresh press: the way home, as ever
    expect(acted).toEqual(['construct', 'travel_return']);
  });

  it('a held act goes on as before: the next site, still held, is built; the finished door\'s own act waits for a new press', () => {
    pad.KeyE = true;
    frames(SITE, 60);
    frames(NEXT_SITE, 60);
    expect(acted).toEqual(['construct', 'construct']);
    acted.length = 0;
    frames(SITE, 60);
    frames(DOOR, 30);
    expect(acted).toEqual(['construct']);
  });

  it('an instant act, held, still repeats on the talk cooldown when no hold was completed', () => {
    keys.KeyE = true;
    frames(TALK, 50); // 0.83 s: once at once, and again when the 0.6 s cooldown is out (G-14b: it was "Return home" here)
    expect(acted).toEqual(['npc', 'npc']);
  });

  it('the same spot\'s same act runs straight on, as it always did: a plot harvested with E held is planted too', () => {
    keys.KeyE = true;
    frames(HARVEST, 61); // the harvest completes (1 s)
    frames(PLANT, 5);
    expect(acted).toEqual(['plot', 'plot']);
  });

  it('a keyboard player still holding E after the drawbridge: a mouse-worked site crossing his view does not end the block', () => {
    keys.KeyE = true;
    frames(GATE, 80); // the drawbridge's hold completes (1.2 s)
    frames(HOME, 5);
    frame(SITE); // one of his sites crosses the view: it is worked by the mouse, which is up
    frames(HOME, 5);
    expect(acted).toEqual(['campaign_gate']);
    keys.KeyE = false;
    frame(HOME);
    keys.KeyE = true;
    frame(HOME); // a fresh press: the way home
    expect(acted).toEqual(['campaign_gate', 'travel_return']);
  });
});

// G-14b · "Return home" answers only a press made on it. Golden first, written and run on the base: what each of these
// did there is said beside it, where this wave changed it.
const BENCH: Target = { id: 'richards-jail', kind: 'campaign_piece', duration: 0.55, actionable: false, label: "Richard's workbench" };
const PIECE: Target = { ...BENCH, actionable: true, label: "Set the next piece of Richard's Jail (0/8)" };
const TALK: Target = { id: 'richard', kind: 'npc', duration: 0, actionable: true, label: 'Talk to Richard the Strong' };
const DEVICES: [string, () => Record<string, boolean>][] = [['the keyboard\'s E', () => keys], ['the pad\'s or touch\'s interact', () => pad]];

describe('"Return home" and a control already down', () => {
  it.each(DEVICES)('%s pressed on it goes home at once', (_n, held) => {
    frames(HOME, 3);
    expect(acted).toEqual([]);
    held().KeyE = true;
    frame(HOME);
    expect(acted).toEqual(['travel_return']);
  });

  it.each(DEVICES)('%s down on a name that does nothing, as the challenge completes and the way home comes up', (_n, held) => {
    frames(BENCH, 3);
    held().KeyE = true;
    frames(BENCH, 20);
    frames(HOME, 20);
    expect(acted).toEqual([]); // base: ['travel_return'], home at once
    held().KeyE = false;
    frame(HOME);
    held().KeyE = true;
    frame(HOME);
    expect(acted).toEqual(['travel_return']);
  });

  it.each(DEVICES)('%s: a hold cut short by walking out of its prompt\'s reach', (_n, held) => {
    held().KeyE = true;
    frames(PIECE, 20); // a third of a second of the 0.55 it needs
    frames(HOME, 20);
    expect(acted).toEqual([]); // base: ['travel_return'], home at once
  });

  it.each(DEVICES)('%s pressed as it comes up, on the very frame', (_n, held) => {
    frames(BENCH, 3);
    held().KeyE = true;
    frame(HOME);
    expect(acted).toEqual([]); // base: ['travel_return'], home at once
  });

  it.each(DEVICES)('%s down across a panel, a pause or a ceremony is no press on it either', (_n, held) => {
    frames(HOME, 3); // offered, the control up
    held().KeyE = true;
    dropHold(st, ctx.holdTarget, ctx.pressable); // frozen
    frames(HOME, 20);
    expect(acted).toEqual([]);
  });

  it.each(DEVICES)('%s held down to go home: nobody who comes along is talked to, until it is pressed for them', (_n, held) => {
    const far = { ...HOME, duration: 0.9 }, tilda: Target = { id: 's1', kind: 'villager', duration: 0, actionable: true, once: true, label: 'Talk to Tilda' };
    frames(far, 2);
    held().KeyE = true;
    frames(far, 20);
    frames(tilda, 60);
    frames({ ...tilda, id: 'road1', kind: 'wayfarer' }, 60);
    frames({ ...tilda, id: '4', kind: 'prisoner' }, 60); // (he has just come in to him by the same press)
    expect(acted).toEqual([]);
    held().KeyE = false;
    frames(tilda, 2);
    held().KeyE = true;
    frames(tilda, 60);
    expect(acted).toEqual(['villager']);
  });

  it.each(DEVICES)('%s already down when a conversation is offered: any other instant act answers as it always did', (_n, held) => {
    held().KeyE = true;
    frames(null, 5);
    frame(TALK);
    expect(acted).toEqual(['npc']);
  });
});

describe('what the player is told of it', () => {
  const told = (words: string, key: string | null, held: boolean, aside = false) => ({ words, key, held, aside });
  it.each<[string, Target | null, ReturnType<typeof told> | null]>([
    ['an instant act', TALK, told('Talk to Richard the Strong', 'E', false)],
    ['one that is held', GATE, told('Open the drawbridge', 'E', true)],
    ['one the mouse works', SITE, told('Build the Challenge Wall (90%)', 'Click', true)],
    ['what cannot be done now names no key', BENCH, told("Richard's workbench", null, true)],
    ['nor does an instant one', { ...TALK, kind: 'cannon', actionable: false, label: 'The Field Cannon is reloading' }, told('The Field Cannon is reloading', null, false)],
    ['what can be done all the while is told apart', { ...HOME, aside: true }, told('Return home', 'E', false, true)],
    ['nothing before them', null, null],
  ])('%s', (_n, target, words) => {
    setPrompt.mockClear();
    frame(target);
    expect(setPrompt.mock.calls).toEqual([[words]]);
  });
});

describe('a hold that has begun', () => {
  it('begins anew when the look goes to something else that the same thing offers', () => {
    const repair: Target = { ...DOOR, kind: 'repair', duration: 0.9, label: 'Repair the Castle Gate' };
    keys.KeyE = true;
    frames(repair, 50); // 0.83 s: nearly mended
    frames(DOOR, 29); // 0.48 s, and it takes 0.5
    expect(acted).toEqual([]);
    frames(DOOR, 2);
    expect(acted).toEqual(['gate']);
  });
});
