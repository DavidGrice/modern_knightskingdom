'use client';
// The stage at the front door: there one turns the knight round, with mouse, finger or the arrow keys, to see them from every
// side, and has them walk. It covers all there is beside the window about them (door.css).
import { useEffect } from 'react';
import { PRESS, ROUND, useTurning } from '../character/useTurning';
import { Button } from '../ui/kit';
import { turntable } from './turn';

export default function Turntable({ walks, onWalk }: { walks: boolean; onWalk: (walks: boolean) => void }) {
  const { slider, turnBy } = useTurning(turntable, 'Turn your knight');
  // whoever stands there next faces one again
  useEffect(() => () => { turntable.turn = Math.round(turntable.turn / ROUND) * ROUND; }, []);
  const words = walks ? 'Let them stand' : 'Let them walk';
  return (
    <div className="door-stage">
      <div className="door-turn" {...slider} />
      <Button mark="turn" className="left" aria-label="Turn them to the left" onClick={() => turnBy(-PRESS)} />
      <Button mark="boot" className="last" aria-label={words} onClick={() => onWalk(!walks)}><span>{words}</span></Button>
      <Button mark="turn" aria-label="Turn them to the right" onClick={() => turnBy(PRESS)} />
    </div>
  );
}
