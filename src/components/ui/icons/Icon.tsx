import { MARKS, type Mark, type MarkName } from '@/lib/marks';

/** One of the game's drawn marks (marks.ts), a little larger than the words beside it unless `size` says how large (a CSS
 *  length). How its layers are painted is the style's business: `.ico` in kit.css and in each skin. */
export default function Icon({ name, size }: { name: MarkName; size?: string }) {
  const { of, fill, cut, line }: Mark = MARKS[name];
  return (
    <svg className="ico" data-of={of} viewBox="0 0 24 24" style={size ? { width: size, height: size } : undefined} aria-hidden="true">
      {fill && <path className="wash" d={fill} />}
      {fill && <path className="body" d={fill} />}
      {cut && <path className="cut" d={cut} />}
      {line && <path className="line" d={line} />}
    </svg>
  );
}
