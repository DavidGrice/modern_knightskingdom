// CLN-26 · what the player is looking at, and acting on it: the frame's interaction targeting (findTarget), the prompt
// naming it and the control that does it on the device in hand, and the act — an instant one (talk, mount, use) at
// once, and again every 0.6 s (the talk cooldown) while the control stays held; a held one (build, gather, train) with
// its progress, and a completed hold kept from firing an instant act (but its own spot's same act), or a different kind
// of target in the same spot, until the control is pressed again; "Return Home" answers only a press made on it (G-14b).
// Moved from PlayerController.tsx as it was.
import type * as THREE from 'three';
import { useAppStore } from '@/game/store/appStore';
import type { useGameStore } from '@/game/store/gameStore';
import { resolveInputDevice, interactLabel, clickHoldLabel } from '@/game/inputMode';
import { combatState, CLICK_HELD_TARGET_KINDS } from '@/game/combat';
import { findTarget } from './findTarget';
import { performAction } from './performAction';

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
  /** G-14b · the control seen up while "Return Home" is what is offered: the next press is one made on it */
  homeArmed: { current: boolean };
  grounded: { current: boolean };
  vel: { current: THREE.Vector3 };
  yaw: { current: number };
}

/** interaction targeting + hold-E (construction sites AND gathering — 'tree'/'rock'/'fishing'/'herb', requested
 *  2026-07-30 "for mechanical consistency" — are held via LMB/combatState.lmbDown instead, so building and gathering
 *  both use the same click-and-hold feel as the aerial build-mode placement and the ordinary attack button, not a
 *  separate E prompt) */
export function holdToAct(ctx: HoldCtx, st: ReturnType<typeof useGameStore.getState>, dt: number): void {
  const { camera, pos, kb, isDown, pad, talkCooldown, holdTarget, holdTime, holdJustCompletedId, holdJustCompletedKind, homeArmed, grounded, vel, yaw } = ctx;
  const target = findTarget({ camera, pos }, st);
  st.setTargetKind(target ? (target.kind === 'rock' ? 'rock' : target.kind === 'fishing' ? 'fishing' : target.kind) : null);
  const isClickHeld = !!target && CLICK_HELD_TARGET_KINDS.has(target.kind);
  // Wave 15: the prompt has to name the control that ACTUALLY performs
  // it on whatever device the player is currently on — see
  // game/inputMode.ts's header for why "Click" is keyboard/mouse-only
  // (gamepad/touch never got a separate hold-input for gathering; they
  // still hold their ordinary Interact button, same as heldInput below
  // reads). HUD.tsx's kk-prompt regex reads the key back as one token, or
  // two for the labels that have a space ('Up Arrow', 'L-Stick Click').
  const settings = useAppStore.getState().settings;
  const promptDevice = resolveInputDevice(settings.inputMode, st.activeInputDevice);
  const eLabel = interactLabel(promptDevice, settings);
  st.setPrompt(
    target
      ? target.duration > 0
        ? target.actionable ? `Hold ${isClickHeld ? clickHoldLabel(promptDevice, settings) : eLabel} — ${target.label}` : target.label
        : `${eLabel} — ${target.label}`
      : null,
  );
  talkCooldown.current = Math.max(0, talkCooldown.current - dt);
  // keyboard's E no longer drives construction/gathering (that's now the
  // attack button's job, matching the aerial build-mode's click-and-hold
  // feel) — but gamepad/touch have no separate "hold to build/gather"
  // input mapped, so their interact button (pad.current, NOT the real
  // keyboard key) still works for it, same as always
  const heldInput = isClickHeld ? (combatState.lmbDown || pad.current[kb.interact]) : isDown(kb.interact);
  // a completed hold is remembered while the control that completed it is still down — the mouse button or the pad's
  // interact for a click-held kind, the interact key or button (isDown reads both) for any other — or the control of
  // what is in front now: G-12b · judged by the latter alone, a click-held site crossing the view of a keyboard player
  // still holding E after the drawbridge (the site reads only the mouse and the pad) ended it, and "Return Home" fired
  const done = holdJustCompletedKind.current;
  const doneHeld = done !== null
    && (CLICK_HELD_TARGET_KINDS.has(done) ? (combatState.lmbDown || pad.current[kb.interact]) : isDown(kb.interact));
  if (!heldInput && !doneHeld) {
    holdJustCompletedId.current = null;
    holdJustCompletedKind.current = null;
  }
  // a completed hold whose control is still down fires no instant act but its own spot's same act (a harvested plot's
  // planting, which a held E always ran straight on into) — not the spot's next kind (a finished door's own 'gate'),
  // nor anything else the finished work leaves in front of the player: G-12b · at a destination the work done (the
  // last swing of a site, a Build Race piece) leaves only the ground's instant "Return Home", which a gamepad's or touch
  // screen's held interact button (it builds there, and is isDown's too) ran straight into, sending the player home
  // the moment the wall stood. A held act (the next tree, the next site) carries on as before. G-16b · a `once` act is
  // remembered as a completed hold is, and is itself the same act it may not run on into: a held E at the siege camp's
  // tent hired a crew every 0.6 s while gold and an unmanned engine lasted.
  const sameAct = !!target && holdJustCompletedId.current === target.id && holdJustCompletedKind.current === target.kind;
  const blockedTransition = !!target && holdJustCompletedId.current !== null
    && (sameAct ? !!target.once : holdJustCompletedId.current === target.id || target.duration === 0);
  // G-14b · "Return Home" answers only a press that began while it was offered: a control already down as it comes up — the
  // challenge completed under it, or the player walked out of the reach of what he was holding it on — sends him nowhere.
  // It comes up wherever nothing else is in reach, so any other prompt lost with E down ran straight into it.
  const home = target?.kind === 'travel_return';
  homeArmed.current = home && (homeArmed.current || !heldInput);
  if (target && target.actionable && heldInput && !blockedTransition && (!home || homeArmed.current)) {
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
      if (holdTarget.current !== target.id) {
        holdTarget.current = target.id;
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
 *  a press made before it taken for one made on "Return Home" */
export function dropHold(st: ReturnType<typeof useGameStore.getState>, holdTarget: { current: string | null }, homeArmed: { current: boolean }): void {
  if (st.prompt) st.setPrompt(null);
  if (st.actionProgress !== null) st.setActionProgress(null);
  holdTarget.current = null;
  homeArmed.current = false;
}
