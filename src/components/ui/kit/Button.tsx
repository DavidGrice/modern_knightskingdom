import type { ComponentProps } from 'react';
import Icon from '../icons/Icon';
import type { MarkName } from '../icons/marks';
import { cls } from './cls';

export interface ButtonProps extends ComponentProps<'button'> {
  /** `main`: what one most likely came for, once on a screen; `quiet`: what one may leave alone; `danger`: what cannot be
   *  undone */
  kind?: 'main' | 'quiet' | 'danger';
  mark?: MarkName;
  /** as large as the front door's, its words at the left */
  large?: boolean;
  /** as wide as what it stands in */
  wide?: boolean;
}

export function Button({ kind, mark, large, wide, className, children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={cls('ui-btn', kind, large && 'large', wide && 'wide', className)} {...rest}>
      {mark && <Icon name={mark} />}
      {children}
    </button>
  );
}
