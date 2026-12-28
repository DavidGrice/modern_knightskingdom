'use client';
import { useMemo, type RefObject } from 'react';
import { useMeasures, type Measures } from '@/components/ui/useMeasures';
import { doorShape, type DoorShape, type Stands } from '@/skins/view';

const shapeOf = ({ width, height, rem, notch }: Measures, stage: boolean) => doorShape(width, height, rem, notch, stage);

/** How the front door folds in this window (skins/view.ts) for what `stands` there; `rem` as useMeasures has it. */
export function useDoorShape(rem: RefObject<HTMLElement | null>, stands: Stands): DoorShape {
  const measures = useMeasures(rem);
  // (the very same for every screen in a wide window: nothing on the cover has to change from one to the next)
  const plain = useMemo(() => shapeOf(measures, false), [measures]);
  const stage = useMemo(() => (plain.fold === 'wide' ? plain : shapeOf(measures, true)), [measures, plain]);
  return stands === 'stage' ? stage : plain;
}
