'use client';
// What stands under the fingers of whoever plays without keys: the surface they look round with and tap on, the stick, and the
// buttons, in the layout they have chosen (Options, Controls; game/touch/layouts.ts). It draws them and tells the fingers' own
// logic where each finger is (game/touch/fingers.ts). What comes of it is made in the world, once a frame (components/fps/
// fingers/guide.ts): nothing here knows of blows or of steps.
//
// The buttons act as a finger comes down. The whole surface follows the fingers, not each button its own, so that a thumb that
// slides off one still holds it, and turns the view with it.
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { cls, Knob, Reticle } from '@/components/ui/kit';
import { nearestFoe } from '@/components/fps/fingers/foes';
import { dropGuide, FOE_NEAR, goesByStick } from '@/components/fps/fingers/guide';
import { mainDoes } from '@/components/fps/fingers/main';
import { noteInputDevice } from '@/game/inputMode';
import { inPlay } from '@/game/inPlay';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { Fingers, type Down } from '@/game/touch/fingers';
import { detectMouse, detectTouch, resetTouchState, showTouchControls, touchState } from '@/game/touchInput';
import { useRafPoll } from './useRafPoll';
import { useReading } from './useReading';

/** how far the stick goes, of the breadth of its ring */
const REACH = 0.43;
/** the thumb that walks has the left part of the screen for it, short of the top, where one reads (shares) */
const ACROSS = 0.45, DOWN = 0.32;

/** whether the game is played with the on-screen controls (touchInput.ts's showTouchControls) */
export function useTouchPlay(): boolean {
  const inputMode = useAppStore((s) => s.settings.inputMode);
  const [touchCapable] = useState(detectTouch), [hasMouse] = useState(detectMouse);
  return showTouchControls(inputMode, touchCapable, hasMouse);
}

/** the large button: its mark is that of what it does just now */
function Main() {
  const { mark, words } = useReading(() => mainDoes(useGameStore.getState()));
  return <Knob does="main" mark={mark} word="Act" what={words} />;
}

const ONE = <><Knob small does="jump" mark="boot" word="Jump" /><Knob small does="guard" mark="shield" word="Guard" /><Main /></>;
const TWO = (
  <>
    <Knob small does="roll" mark="turn" word="Roll" /><Knob small does="jump" mark="boot" word="Jump" /><Knob small does="block" mark="shield" word="Guard" />
    <Knob does="interact" mark="hand" word="Act" /><Knob does="attack" mark="swords" word="Strike" />
  </>
);

/** whom or what they have tapped, while it is on the screen: it is moved from frame to frame, past React */
function Chosen() {
  const foe = useReading(() => touchState.mark.foe), ring = useRef<HTMLDivElement>(null);
  useRafPoll(0, () => {
    const { x, y, vis } = touchState.mark;
    if (!ring.current) return;
    ring.current.style.opacity = vis ? '1' : '0';
    ring.current.style.transform = `translate(-50%, -50%) translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  });
  return <div ref={ring} className="touch-chosen" style={{ opacity: 0 }}><Reticle foe={foe} /></div>;
}

function Surface({ stick, buttons, set }: { stick: boolean; buttons: ReactNode; set: string }) {
  const fingers = useRef(new Fingers()), ring = useRef<HTMLDivElement>(null), knob = useRef<HTMLElement>(null);
  /** the button each finger holds, which is lit meanwhile */
  const lit = useRef(new Map<number, Element>());

  /** the ring lies where the thumb came down, and goes back to its corner when it is lifted */
  const rest = useRef<DOMRect | null>(null);
  const draw = useCallback(() => {
    const { stick: now } = fingers.current, box = rest.current;
    if (!ring.current || !knob.current) return;
    ring.current.style.transform = now && box ? `translate(${now.x - box.left - box.width / 2}px, ${now.y - box.top - box.height / 2}px)` : '';
    knob.current.style.transform = now ? `translate(${now.dx}px, ${now.dy}px)` : '';
    ring.current.classList.toggle('runs', !!now?.runs);
  }, []);

  // a window, a rest or the view from above takes the controls away, and so does another layout: whatever was held is let go of,
  // so that a stick held as a window opened walks nobody on behind it
  useEffect(() => {
    const own = fingers.current, held = lit.current;
    const letGo = () => {
      own.forget();
      held.forEach((button) => button.classList.remove('on'));
      held.clear();
      resetTouchState();
      dropGuide();
      draw();
    };
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('blur', letGo);
      letGo();
    };
  }, [draw]);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') noteInputDevice('touch');
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const button = (e.target as Element).closest('[data-does]'), what: Down = {};
    if (button) {
      what.button = button.getAttribute('data-does') as Down['button'];
      button.classList.add('on');
      lit.current.set(e.pointerId, button);
    } else if (stick && ring.current && e.clientX < window.innerWidth * ACROSS && e.clientY > window.innerHeight * DOWN) {
      if (!fingers.current.stick) rest.current = ring.current.getBoundingClientRect();
      what.reach = (rest.current?.width || 100) * REACH;
    }
    fingers.current.down(e.pointerId, e.clientX, e.clientY, e.timeStamp, what);
    draw();
  };
  const move = (e: PointerEvent) => {
    fingers.current.move(e.pointerId, e.clientX, e.clientY);
    draw();
  };
  const up = (e: PointerEvent) => {
    fingers.current.up(e.pointerId, e.timeStamp, e.type !== 'pointerup');
    const button = lit.current.get(e.pointerId);
    lit.current.delete(e.pointerId);
    if (button && ![...lit.current.values()].includes(button)) button.classList.remove('on');
    draw();
  };

  return (
    <div className="ui-screen touch-controls" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
      {set !== 'two' && <Chosen />}
      {stick && <div ref={ring} className="ui-stick"><i ref={knob} /></div>}
      <div className={cls('touch-buttons', set)}>{buttons}</div>
    </div>
  );
}

function Laid() {
  const layout = useAppStore((s) => s.settings.touchLayout);
  // (where no way is known, whoever goes by tapping has the stick and the large button)
  const byStick = useReading(() => goesByStick(useGameStore.getState())), set = layout === 'tap' && byStick ? 'one' : layout;
  const foes = useReading(() => set === 'tap' && !!nearestFoe(useGameStore.getState().destination ?? null, FOE_NEAR), 200);
  const buttons = set === 'one' ? ONE : set === 'two' ? TWO : foes && <Knob does="guard" mark="shield" word="Guard" />;
  return <Surface key={`${layout} ${set}`} stick={set !== 'tap'} buttons={buttons} set={set} />;
}

export default function TouchControls() {
  const playing = useGameStore((s) => inPlay(s) && !s.photoMode && !s.ceremony), isTouch = useTouchPlay();
  useEffect(() => { touchState.active = isTouch; }, [isTouch]);
  return isTouch && playing ? <Laid /> : null;
}
