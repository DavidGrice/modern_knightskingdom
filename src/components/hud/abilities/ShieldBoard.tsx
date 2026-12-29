'use client';
// The shield one wears, to lay plates on: with the mouse one drags them or presses where they go, with a finger one presses,
// with the keyboard one moves them by the arrow keys. Whatever can be done here can be done with the buttons beside it too.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { stonesAt, type Laid } from '@/game/mosaic/mosaic';
import { plateOf, type PlateId } from '@/game/mosaic/plates';
import { bestSpot } from '@/game/mosaic/laying';
import { ROW, placeAt } from '@/game/mosaic/shields';
import { useGameStore } from '@/game/store/gameStore';
import { tint } from '@/skins/paint';
import Drawn, { type Paint } from './Drawn';
import { landingAt, landingOn, sizeOf, type Held, type Landing } from './holding';
import { paintPlate, paintRound, paintShield, shieldFit, type Fit, type Look, type Pen } from './plates';
import type { Laying } from './useLaying';

/** the pointer has to go so far before it drags what it has taken (pixels) */
const DRAGS = 6;

/** the plate where it would lie: seen through, with a line round it; crossed out where it would stick out */
function paintLanding(g: Pen, look: Look, held: Held, { spot, gone }: Landing, laid: Laid, fit: Fit): void {
  const { s, x, y } = fit, places = stonesAt(held.id, spot)?.map(({ place }) => place) ?? [], wide = Math.max(2, s * .1);
  if (!gone) {
    const [across, down] = sizeOf(held), left = x + spot[0] * s, top = y + spot[1] * s, red = look.plain?.ink ?? tint(look.stones.dyes.combat, .15);
    g.strokeStyle = red;
    g.lineWidth = wide;
    g.strokeRect(left, top, across * s, down * s);
    g.beginPath();
    g.moveTo(left, top);
    g.lineTo(left + across * s, top + down * s);
    g.moveTo(left + across * s, top);
    g.lineTo(left, top + down * s);
    g.stroke();
    return;
  }
  g.globalAlpha = .78;
  paintPlate(g, look, held.id, spot, s, x, y);
  g.globalAlpha = 1;
  const pale = look.plain?.page ?? '#ffffff', dark = look.plain?.ink ?? '#14110c';
  for (const id of gone) { // what gives way
    const theirs = stonesAt(id, laid[id])!.map(({ place }) => place);
    g.setLineDash([s * .25, s * .2]);
    paintRound(g, theirs, fit, wide, dark);
    g.setLineDash([]);
  }
  paintRound(g, places, fit, wide * 1.9, dark);
  paintRound(g, places, fit, wide * .9, look.plain ? pale : gone.length ? look.stones.dyes.farming : pale);
}

export interface Boarded {
  /** for a plate in the hand: a mouse that goes down on it may drag it */
  grab: (e: PointerEvent, held: Held) => void;
  /** and a key pressed on it takes it onto the board, where the arrow keys go on; so does one on a plate that lies there */
  take: (id: PlateId) => void;
  board: ReactNode;
}

/** The board, and what the plates beside it need to be dragged onto it. */
export function useBoard(laying: Laying): Boarded {
  const { shield, laid, reading, held, over, skill } = laying;
  const canvas = useRef<HTMLCanvasElement>(null), dragged = useRef(false);
  /** ends the drag that goes on, if one does */
  const stopDrag = useRef<(() => void) | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number; s: number } | null>(null);
  const lifted = drag && held && Object.hasOwn(laid, held.id) ? held.id : null;

  const paint: Paint = useCallback((g, look, wide, high) => {
    const fit = shieldFit(shield.id, wide, high), rest = lifted ? Object.fromEntries(Object.entries(laid).filter(([id]) => id !== lifted)) : laid;
    paintShield(g, look, shield.id, rest, fit, lifted ? undefined : reading);
    const line = look.plain?.ink ?? '#fffbe8', shade = look.plain?.page ?? 'rgba(20,14,4,.7)';
    const round = (places: readonly number[]) => { paintRound(g, places, fit, fit.s * .16, shade); paintRound(g, places, fit, fit.s * .07, line); };
    if (held && Object.hasOwn(laid, held.id) && !lifted) round(stonesAt(held.id, laid[held.id])!.map(({ place }) => place));
    else if (!held) round(reading.fields[skill].places);
    if (held && over) paintLanding(g, look, held, over, laid, fit);
  }, [shield, laid, reading, held, over, skill, lifted]);

  /** where the pointer is on the shield, in stones from its upper left place, and how wide a stone is on the screen */
  const placeOf = (e: { clientX: number; clientY: number }) => {
    const sheet = canvas.current!, box = sheet.getBoundingClientRect(), dots = sheet.width / box.width, fit = shieldFit(shield.id, sheet.width, sheet.height);
    return { x: ((e.clientX - box.left) * dots - fit.x) / fit.s, y: ((e.clientY - box.top) * dots - fit.y) / fit.s, s: fit.s / dots };
  };
  const plateAt = (x: number, y: number) => {
    const place = placeAt(Math.floor(x), Math.floor(y));
    return x < 0 || x >= ROW || !shield.has[place] ? undefined : Object.keys(laid).find((id) => stonesAt(id, laid[id])!.some((it) => it.place === place));
  };
  const near = ({ x, y }: { x: number; y: number }) => x > -2 && y > -2 && x < shield.wide + 2 && y < shield.high + 2;
  const under = (what: Held, at: { x: number; y: number }) => (near(at) ? landingAt(shield.id, laid, what, at.x, at.y) : null);

  const grab = (e: PointerEvent, what: Held, from: 'hand' | 'shield' = 'hand') => {
    dragged.current = false;
    if (e.button || e.pointerType === 'touch') return; // (a finger scrolls the page, and presses)
    stopDrag.current?.();
    const { clientX, clientY, pointerId } = e;
    let moves = false;
    const move = (at: globalThis.PointerEvent) => {
      if (at.pointerId !== pointerId || (!moves && Math.hypot(at.clientX - clientX, at.clientY - clientY) < DRAGS)) return;
      if (!moves) laying.hold(what.id, what.turn);
      const place = placeOf(at);
      setDrag({ x: at.clientX, y: at.clientY, s: place.s });
      // (R turns it on the way)
      laying.aim(under(moves ? latest.current.held ?? what : what, place));
      moves = dragged.current = true;
    };
    const stop = () => {
      stopDrag.current = null;
      setDrag(null);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', drop);
      window.removeEventListener('pointercancel', stop);
    };
    const drop = (at: globalThis.PointerEvent) => {
      if (at.pointerId !== pointerId) return;
      stop();
      if (moves) latest.current.drop(at, from);
    };
    stopDrag.current = stop;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', stop);
  };
  /** a drag lives through many renders: here it finds what is true just now */
  const latest = useRef({ held, drop: (_: globalThis.PointerEvent, __: 'hand' | 'shield') => {} });
  latest.current = {
    held,
    drop: (at, from) => {
      const landing = held && under(held, placeOf(at));
      if (landing) laying.lay(landing);
      else if (held && from === 'shield') laying.takeOff(held.id);
      else laying.hold(null);
    },
  };
  // whoever lets go of the plate while it is dragged, with Escape or by leaving the window, ends the drag too
  useEffect(() => { if (!held) stopDrag.current?.(); }, [held]);
  useEffect(() => () => stopDrag.current?.(), []);

  const press = (e: MouseEvent<HTMLCanvasElement>) => {
    if (dragged.current) { dragged.current = false; return; } // (the click that comes of letting go)
    if (!e.detail) { enter(); return; } // (a key's, or a gamepad's)
    const at = placeOf(e), id = plateAt(at.x, at.y);
    if (!held) { if (id) laying.hold(id, laid[id][2]); return; }
    if (id === held.id && held.turn === laid[id][2]) { laying.hold(null); return; }
    if (near(at)) laying.lay(landingAt(shield.id, laid, held, at.x, at.y));
  };
  const enter = () => {
    if (held && over) laying.lay(over);
    else if (held) laying.findPlace();
    else takeAny();
  };
  /** a plate from the hand, shown at once where it would do most good; or one from the shield, where it lies */
  const take = (id: PlateId) => {
    const best = Object.hasOwn(laid, id) ? landingOn(shield.id, laid, { id, turn: laid[id][2] }, laid[id]) : bestSpot(useGameStore.getState().mosaic, laying.levels, id);
    laying.hold(id, best?.spot[2] ?? 0);
    if (best) laying.aim(best);
    canvas.current!.focus({ preventScroll: true });
  };
  const takeAny = () => {
    const id = laying.hand[0] ?? Object.keys(laid)[0];
    if (id) take(id);
  };
  const step = (dx: number, dy: number) => {
    if (!held) { takeAny(); return; }
    const from = over?.spot ?? laid[held.id] ?? [Math.floor(shield.wide / 2), Math.floor(shield.high / 2)], [wide, high] = sizeOf(held);
    const x = Math.min(shield.wide - wide, Math.max(0, from[0] + dx)), y = Math.min(shield.high - high, Math.max(0, from[1] + dy));
    const next = landingOn(shield.id, laid, held, [x, y, held.turn]);
    laying.aim(next);
    laying.say(`Row ${y + 1}, place ${x + 1}. ${!next.gone ? 'It would stick out over the rim.' : next.gone.length ? `${next.gone.length > 1 ? `${next.gone.length} plates` : 'A plate'} would give way.` : 'It fits.'}`);
  };
  const keys: Record<string, () => void> = {
    ArrowLeft: () => step(-1, 0), ArrowRight: () => step(1, 0), ArrowUp: () => step(0, -1), ArrowDown: () => step(0, 1),
    Enter: enter, ' ': enter,
    Delete: () => { if (held && Object.hasOwn(laid, held.id)) laying.takeOff(held.id); },
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !keys[e.key]) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat || e.key.startsWith('Arrow')) keys[e.key](); // (one that is held down lays one plate, and not all of them)
  };

  const [wide, high] = drag && held ? sizeOf(held) : [0, 0];
  return {
    grab, take,
    board: (
      <>
        <Drawn
          ref={canvas} paint={paint} className="ab-canvas" tabIndex={0} role="application"
          aria-label={`${shield.name}. The arrow keys move a plate, R turns it, Enter lays it.`}
          onPointerDown={(e) => { const at = placeOf(e), id = plateAt(at.x, at.y); dragged.current = false; if (id && !held) grab(e, { id, turn: laid[id][2] }, 'shield'); }}
          onPointerMove={(e) => { if (held && !stopDrag.current && e.pointerType !== 'touch') laying.aim(under(held, placeOf(e))); }}
          onPointerLeave={(e) => { if (!stopDrag.current && e.pointerType !== 'touch' && document.activeElement !== canvas.current) laying.aim(null); }}
          onClick={press} onKeyDown={onKeyDown}
          style={{ cursor: held ? 'crosshair' : 'pointer' }}
        />
        {drag && held && !over && createPortal(
          <PlatePicture held={held} className="ab-ghost" style={{ left: drag.x, top: drag.y, width: wide * drag.s, height: high * drag.s }} />, document.body,
        )}
      </>
    ),
  };
}

/** a plate by itself, as it is held; its size is its stylesheet's to say, or `style`'s */
export function PlatePicture({ held: { id, turn }, ...rest }: { held: Held; className?: string; style?: CSSProperties }) {
  const paint: Paint = useCallback((g, look, wide, high) => {
    const [across, down] = sizeOf({ id, turn }), s = Math.max(1, Math.floor(Math.min(wide / across, high / down)));
    if (plateOf(id)) paintPlate(g, look, id, [0, 0, turn], s, Math.round((wide - across * s) / 2), Math.round((high - down * s) / 2));
  }, [id, turn]);
  return <Drawn paint={paint} aria-hidden="true" {...rest} />;
}
