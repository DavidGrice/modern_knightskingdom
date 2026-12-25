// The game's own stylesheets, read for a test: every rule under the selectors a browser makes of it, however it is nested.
import { readFileSync } from 'node:fs';
import postcss, { type ChildNode, type Container, type Rule } from 'postcss';

export interface CssRule {
  /** its selectors, each with all that it is nested in */
  selectors: string[];
  /** what else stands round it, from the outside in: `@layer skin`, `@media (width < 36rem)` */
  within: string[];
  /** what it says itself, in order: `[property, value]` */
  says: [property: string, value: string][];
  line: number;
}

/** `inner` as it reads inside a rule for `outer`. */
const nested = (outer: string, inner: string) => (inner.includes('&') ? inner.replaceAll('&', outer) : `${outer} ${inner}`);

export function readCss(file: string | URL): CssRule[] {
  const rules: CssRule[] = [];
  const read = (box: Container<ChildNode>, selectors: string[], within: string[]) => {
    const says = (box.nodes ?? []).flatMap((n): [string, string][] => (n.type === 'decl' ? [[n.prop, n.value + (n.important ? ' !important' : '')]] : []));
    if (says.length) rules.push({ selectors, within, says, line: box.source?.start?.line ?? 0 });
    for (const node of box.nodes ?? []) {
      if (node.type === 'rule') {
        const own = (node as Rule).selectors;
        read(node, selectors.length ? selectors.flatMap((outer) => own.map((inner) => nested(outer, inner))) : own, within);
      } else if (node.type === 'atrule' && node.nodes) {
        read(node, selectors, [...within, `@${node.name} ${node.params}`.trim()]);
      }
    }
  };
  read(postcss.parse(readFileSync(file, 'utf8')), [], []);
  return rules;
}

/** What says where a thing stands or how large it is: the business of whoever lays a screen out, never of a style. */
export const PLACES = /^(position|inset|top|right|bottom|left|z-index|transform|translate|scale|display|float|order|container|(min-|max-)?(width|height)|line-height|font-size|white-space|(margin|padding|grid|flex|gap|overflow|align|justify|place)(-.*)?)$/;

/** What an ornament is added with: it has to be put somewhere. */
export const isOrnament = (selector: string): boolean => selector.includes('::');

/** How well words of one colour can be read on another, both `#rrggbb`: 1 not at all, 21 black on white (WCAG 2). */
export function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4));
    return .2126 * r + .7152 * g + .0722 * bl;
  };
  const [dark, bright] = [light(a), light(b)].sort((x, y) => x - y);
  return (bright + .05) / (dark + .05);
}
