import type { ReactNode } from 'react';
import { cls } from '@/components/ui/kit';

/** Words with nothing in them to press. They are a stop for the keyboard and a gamepad, which come to them and scroll them into view
 *  that way: without it nobody could read what lies below the last button of a page. */
export default function Readable({ name, className, children }: { name: string; className?: string; children: ReactNode }) {
  return <div className={cls('readable', className)} role="group" aria-label={name} tabIndex={0}>{children}</div>;
}
