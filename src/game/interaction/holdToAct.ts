// CLN-26 · what the player is looking at, and acting on it: the frame's interaction targeting (findTarget), the prompt
// naming it and the control that does it on the device in hand, and the act — an instant one (talk, mount, use) at
// once, and again every 0.6 s (the talk cooldown) while the control stays held; a held one (build, gather, train) with
// its progress, and a completed hold kept from firing an instant act (but its own spot's same act), or a different kind
// of target in the same spot, until the control is pressed again; "Return home" and a talk answer only a press made on them
// (G-14b).
// Moved from PlayerController.tsx as it was.
import type * as THREE from 'three';
import { useAppStore } from '@/game/store/appStore';
import type { useGameStore } from '@/game/store/gameStore';
import { resolveInputDevice, interactLabel, clickHoldLabel } from '@/game/inputMode';
import { combatState, CLICK_HELD_TARGET_KINDS } from '@/game/combat';
import { touchState } from '@/game/touchInput';
import { findTarget } from './findTarget';
import { found } from './found';
import { performAction } from './performAction';
import type { Target } from './types';

/** What holdToAct reads from PlayerController: what findTarget aims from (the camera, the player's position), the
 *  controls, the refs it keeps between frames (the talk cooldown, the hold and its time, the hold last completed),
 *  and the player's own refs an act may change (performAction's). */
export interface HoldCtx {
  camera: THREE.Camera;
  pos: { current: THREE.Vector3 };
  kb: Record<string, string>;
  isDown: (code: string) => boolean;
  pad: { current: Record<string, boolean> };
  talkCooldown: { current: number };
  holdTarget: { current: string | null };
  holdTime: { current: number };
  holdJustCompletedId: { current: string | null };
  holdJustCompletedKind: { current: string | null };
  /** G-14b · what of FRESH is offered, once the control was seen up before it: the next press is one made on it (its id) */
  pressable: { current: string | null };
  grounded: { current: boolean };
  vel: { current: THREE.Vector3 };
  yaw: { current: number };
}

/** What answers only a press that began while it was offered: "Return home", whoever can be talked to, and a joust. They come up
 *  wherever nothing else is in reach, and somebody may walk by, so a control held down for something else would run into them;
 *  the chessboard comes up as soon as it is the player's move; and whoever began a joust with it would leave it again. */
const FRESH: ReadonlySet<string> = new Set<Target['kind']>(['travel_return', 'villager', 'wayfarer', 'prisoner', 'joust', 'chess']);

/** interaction targeting + hold-E (construction sites AND gathering — 'tree'/'rock'/'fishing'/'herb', requested
 *  2026-07-30 "for mechanical consistency" — are held via LMB/combatState.lmbDown instead, so building and gathering
 *  both use the same click-and-hold feel as the aerial build-mode placement and the ordinary attack button, not a
 *  separate E prompt) */
export function holdToAct(ctx: HoldCtx, st: ReturnType<typeof useGameStore.getState>, dt: number): void {
  const { camera, pos, kb, isDown, pad, talkCooldown, holdTarget, holdTime, holdJustCompletedId, holdJustCompletedKind, pressable, grounded, vel, yaw } = ctx;
  const target = findTarget({ camera, pos }, st);
  found.target = target;
  st.setTargetKind(target ? (target.kind === 'rock' ? 'rock' : target.kind === 'fishing' ? 'fishing' : target.kind) : null);
  const isClickHeld = !!target && CLICK_HELD_TARGET_KINDS.has(target.kind);
  // Wave 15: the prompt has to name the control that ACTUALLY performs
  // it on whatever device the player is currently on — see
  // game/inputMode.ts's header for why "Click" is keyboard/mouse-only
  // (gamepad/touch never got a separate hold-input for gathering; they
  // still hold their ordinary Interact button, same as heldInput below
  // reads).
  const settings = useAppStore.getState().settings;
  const device = resolveInputDevice(settings.inputMode, st.activeInputDevice);
  st.setPrompt(target && {
    words: target.label,
    key: target.actionable ? (isClickHeld ? clickHoldLabel : interactLabel)(device, settings) : null,
    held: target.duration > 0,
    aside: !!target.aside,
  });
  talkCooldown.current = Math.max(0, talkCooldown.current - dt);
  // keyboard's E no longer drives construction/gathering (that's now the
  // attack button's job, matching the aerial build-mode's click-and-hold
  // feel) — but gamepad/touch have no separate "hold to build/gather"
  // input mapped, so their interact button (pad.current, NOT the real
  // keyboard key) still works for it, same as always
  // (and an attack that a finger has meant for a foe works at nothing: touchState.strikes)
  const works = combatState.lmbDown && !touchState.strikes;
  const heldInput = isClickHeld ? (works || pad.current[kb.interact]) : isDown(kb.interact);
  // a completed hold is remembered while the control that completed it is still down — the mouse button or the pad's
  // interact for a click-held kind, the interact key or button (isDown reads both) for any other — or the control of
  // what is in front now: G-12b · judged by the latter alone, a click-held site crossing the view of a keyboard player
  // still holding E after the drawbridge (the site reads only the mouse and the pad) ended it, and "Return home" fired
  const done = holdJustCompletedKind.current;
  const doneHeld = done !== null
    && (CLICK_HELD_TARGET_KINDS.has(done) ? (works || pad.current[kb.interact]) : isDown(kb.interact));
  if (!heldInput && !doneHeld) {
    holdJustCompletedId.current = null;
    holdJustCompletedKind.current = null;
  }
  // a completed hold whose control is still down fires no instant act but its own spot's same act (a harvested plot's
  // planting, which a held E always ran straight on into) — not the spot's next kind (a finished door's own 'gate'),
  // nor anything else the finished work leaves in front of the player: G-12b · at a destination the work done (the
  // last swing of a site, a Build Race piece) leaves only the ground's instant "Return home", which a gamepad's or touch
  // screen's held interact button (it builds there, and is isDown's too) ran straight into, sending the player home
  // the moment the wall stood. A held act (the next tree, the next site) carries on as before. G-16b · a `once` act is
  // remembered as a completed hold is, and is itself the same act it may not run on into: a held E at the siege camp's
  // tent hired a crew every 0.6 s while gold and an unmanned engine lasted.
  const sameAct = !!target && holdJustCompletedId.current === target.id && holdJustCompletedKind.current === target.kind;
  const blockedTransition = !!target && holdJustCompletedId.current !== null
    && (sameAct ? !!target.once : holdJustCompletedId.current === target.id || target.duration === 0);
  // G-14b · (FRESH) a control already down as "Return home" comes up — the challenge completed under it, or the player walked
  // out of the reach of what he was holding it on — sends him nowhere. And who holds it to go home talks to nobody.
  const fresh = !!target && FRESH.has(target.kind);
  if (!fresh) pressable.current = null;
  else if (pressable.current !== target.id) pressable.current = heldInput ? null : target.id;
  if (target && target.actionable && heldInput && !blockedTransition && (!fresh || pressable.current === target.id)) {
    if (target.duration === 0) {
      if (talkCooldown.current <= 0) {
        performAction({ grounded, pos, talkCooldown, vel, yaw }, target, st);
        talkCooldown.current = 0.6;
        if (target.once) {
          holdJustCompletedId.current = target.id;
          holdJustCompletedKind.current = target.kind;
        }
      }
    } else {
      // (one thing may offer more than one act, and each is held for from its beginning: a gate is mended, or shut)
      const act = `${target.kind} ${target.id}`;
      if (holdTarget.current !== act) {
        holdTarget.current = act;
        holdTime.current = 0;
      }
      holdTime.current += dt;
      st.setActionProgress(Math.min(1, holdTime.current / target.duration));
      if (holdTime.current >= target.duration) {
        performAction({ grounded, pos, talkCooldown, vel, yaw }, target, st);
        holdTime.current = 0;
        holdJustCompletedId.current = target.id;
        holdJustCompletedKind.current = target.kind;
      }
    }
  } else {
    if (holdTarget.current) {
      holdTarget.current = null;
      st.setActionProgress(null);
    }
  }
}

/** frozen (paused, a panel, the build view, a ceremony): no prompt, no progress, and no hold carried across — nor (G-14b)
 *  a press made before it taken for one made on "Return home" */
export function dropHold(st: ReturnType<typeof useGameStore.getState>, holdTarget: { current: string | null }, pressable: { current: string | null }): void {
  found.target = null;
  if (st.prompt) st.setPrompt(null);
  if (st.actionProgress !== null) st.setActionProgress(null);
  holdTarget.current = null;
  pressable.current = null;
}
