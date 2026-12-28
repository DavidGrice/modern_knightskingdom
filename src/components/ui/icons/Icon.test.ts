import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MARKS, type Mark, type MarkName } from '@/lib/marks';
import Icon from './Icon';

/** how many numbers each step of a path takes */
const TAKES: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** Where a path has been after each of its steps; throws if it is no path. */
function ends(path: string): [x: number, y: number][] {
  const been: [number, number][] = [];
  let x = 0, y = 0, from = [0, 0];
  for (const [, step, rest] of path.matchAll(/([a-z])([^a-z]*)/gi)) {
    const kind = step.toUpperCase(), takes = TAKES[kind], own = step !== kind;
    // (an arc's two flags may stand together with what follows: "0 1014" would be read wrong here, so none is written so)
    const numbers = (rest.match(/-?(\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    if (takes === undefined || rest.replace(/-?(\d+\.?\d*|\.\d+)|[\s,]/g, '') || (takes ? !numbers.length || numbers.length % takes : numbers.length)) {
      throw new Error(`"${step}${rest}" is no step of a path`);
    }
    if (kind === 'Z') [x, y] = from;
    for (let i = 0; i < numbers.length; i += takes) {
      const [a, b] = numbers.slice(i + takes - 2, i + takes), last = numbers[i + takes - 1];
      if (kind === 'H') x = own ? x + last : last;
      else if (kind === 'V') y = own ? y + last : last;
      else [x, y] = own ? [x + a, y + b] : [a, b];
      if (kind === 'M' && i === 0) from = [x, y];
      been.push([x, y]);
    }
  }
  if (!/^m/i.test(path) || been.length < 2) throw new Error(`"${path}" is no path`);
  return been;
}

describe.each(Object.entries(MARKS) as [MarkName, Mark][])('the mark "%s"', (name, { of, fill, cut, line }) => {
  it('is drawn whole within its square', () => {
    const layers = [fill, cut, line].filter((layer) => layer !== undefined);
    expect(fill ?? line).toBeDefined(); // (what is cut has to be cut into something)
    if (cut) expect(fill).toBeDefined();
    for (const [x, y] of layers.flatMap(ends)) {
      expect(Math.min(x, y), name).toBeGreaterThanOrEqual(0);
      expect(Math.max(x, y), name).toBeLessThanOrEqual(24);
    }
    const drawn = renderToStaticMarkup(h(Icon, { name }));
    expect(drawn).toContain(`data-of="${of}"`);
    expect(drawn.match(/<path/g)).toHaveLength(layers.length + (fill ? 1 : 0)); // (the body twice: its wash and itself)
  });
});
