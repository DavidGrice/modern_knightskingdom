// A canvas to paint on in a test: it draws nothing, notes what it is asked to do, and minds the numbers.
import { vi } from 'vitest';

/** what a real canvas would pass over in silence, or throw at */
function minded(what: string, args: unknown[], wrong: string[]) {
  for (const arg of args) if (typeof arg === 'number' && !Number.isFinite(arg)) wrong.push(`${what}(${args.join(', ')})`);
}

/** Who listens in: hears each call and each thing that is set on the pen, as it comes. Two paintings that are told the same way look
 *  the same. */
export type Note = (what: string, ...args: unknown[]) => void;

export interface Pen {
  /** give this to the painter */
  g: CanvasRenderingContext2D;
  /** how often each method was called */
  calls: Map<string, number>;
  /** numbers that are none, colours that are none, arcs of less than nothing */
  wrong: string[];
  /** what was saved and not restored */
  depth: () => number;
}

const COLOUR = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgb|hsl)a?\([^)]+\)|transparent|white|black)$/i;

/** `canvas`: the sheet that it is the pen of, for a painter who asks how large that is */
export function pen(note?: Note, wrong: string[] = [], canvas: object = {}): Pen {
  const calls = new Map<string, number>(), said: Record<string, unknown> = { canvas, globalAlpha: 1, lineWidth: 1 }, kept: Record<string, unknown>[] = [];
  let depth = 0;
  const gradient = (made: string) => {
    let last = -Infinity;
    return {
      addColorStop: (at: number, colour: string) => {
        note?.('stop', at, colour);
        if (!(at >= 0 && at <= 1) || at < last || !COLOUR.test(colour)) wrong.push(`${made} stop ${at} ${colour}`);
        last = at;
      },
    };
  };
  const answers: Record<string, (...args: never[]) => unknown> = {
    save: () => { depth++; kept.push({ ...said }); },
    restore: () => { depth--; Object.assign(said, kept.pop()); },
    createLinearGradient: () => gradient('linear'),
    createRadialGradient: (...[, , from, , , to]: number[]) => { if (from < 0 || to < 0) wrong.push(`radial ${from} ${to}`); return gradient('radial'); },
    createConicGradient: () => gradient('conic'),
    createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    measureText: (words: string) => ({ width: words.length * 6 }),
    arc: (...[, , r]: number[]) => { if (r < 0) wrong.push(`arc of ${r}`); },
    ellipse: (...[, , rx, ry]: number[]) => { if (rx < 0 || ry < 0) wrong.push(`ellipse of ${rx} x ${ry}`); },
  };
  const g = new Proxy(said, {
    get: (_, what: string) => {
      if (what in said) return said[what];
      return (...args: unknown[]) => {
        calls.set(what, (calls.get(what) ?? 0) + 1);
        note?.(what, ...args);
        minded(what, args, wrong);
        return (answers[what] as ((...args: unknown[]) => unknown) | undefined)?.(...args);
      };
    },
    set: (_, what: string, value) => {
      if (typeof value === 'number' && !Number.isFinite(value)) wrong.push(`${what} = ${value}`);
      if (/^(fill|stroke)Style$|^shadowColor$/.test(what) && typeof value === 'string' && !COLOUR.test(value)) wrong.push(`${what} = ${value}`);
      said[what] = value;
      note?.(`${what} =`, value);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { g, calls, wrong, depth: () => depth };
}

/** Puts what a painter asks the browser for into a test: `Path2D`, which tells its shape when it is made a string, and
 *  `document.createElement('canvas')`. */
export function browserToPaintIn(wrong: string[], note?: Note) {
  class Path {
    constructor(of?: unknown) {
      const steps = of === undefined ? [] : [String(of)];
      return new Proxy(this, {
        get: (_, what) => {
          if (typeof what === 'symbol' || what === 'toString') return what === 'toString' ? () => steps.join('; ') : undefined;
          return (...args: unknown[]) => { steps.push(`${what} ${args.join(' ')}`); minded(`Path2D.${what}`, args, wrong); };
        },
      });
    }
  }
  vi.stubGlobal('Path2D', Path);
  vi.stubGlobal('document', {
    createElement: () => {
      const canvas = { width: 0, height: 0, getContext: () => g }, { g } = pen(note, wrong, canvas);
      return canvas;
    },
  });
}
