'use client';
// What stands over the world: the pause menu, and what is said when the game could not be saved, or when the world failed.
// (`pause-overlay` is where a gamepad looks for what it can press: fps/GamepadMenuController.tsx.)
import { useState, type ReactNode } from 'react';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { Button, cls, Sheet } from '../../ui/kit';

/** A window in the middle of the screen, over a world that rests (pause.css). `alert`: something is wrong. */
function Over({ title, alert, className, foot, children }: { title: string; alert?: boolean; className?: string; foot?: ReactNode; children: ReactNode }) {
  return (
    <div className={cls('ui-screen', 'pause-overlay', className)} role={alert ? 'alertdialog' : 'dialog'} aria-modal="true" aria-label={title}>
      <Sheet title={title} foot={foot}>{children}</Sheet>
    </div>
  );
}

/** The game rests. One leaves it once it has been saved, `onLeave`: that answers why it could not be, or null when one is gone.
 *  If it could not, one stays in the game, and may try again or leave without (`onLeaveUnsaved`). */
export default function Pause({ onLeave, onLeaveUnsaved }: { onLeave: () => Promise<string | null>; onLeaveUnsaved: () => void }) {
  const setPaused = useGameStore((s) => s.setPaused);
  const push = useAppStore((s) => s.push);
  const name = useGameStore((s) => s.character?.name);
  const day = useGameStore((s) => s.dayCount) + 1;
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function leave() {
    setSaving(true);
    const why = await onLeave();
    setSaving(false);
    setProblem(why);
  }

  if (problem) {
    return (
      <Over
        key="not saved"
        alert
        title="Not saved"
        foot={
          <>
            <Button disabled={saving} onClick={() => setProblem(null)}>Back</Button>
            <Button kind="danger" disabled={saving} onClick={onLeaveUnsaved}>Leave without saving</Button>
            <Button kind="main" className="last" autoFocus disabled={saving} onClick={leave}>{saving ? 'Saving…' : 'Try again'}</Button>
          </>
        }
      >
        <p>Your holdfast was not saved: {problem}. You are still in the game, and nothing has been lost.</p>
      </Over>
    );
  }
  return (
    <Over key="menu" title="Rest a while">
      <p>{name}, day {day.toLocaleString()}</p>
      <nav className="pause-menu" aria-label="Pause">
        <Button kind="main" mark="keep" large autoFocus onClick={() => setPaused(false)}>Resume</Button>
        <Button mark="cog" large onClick={() => push('options')}>Options</Button>
        <Button mark="crown" large onClick={() => push('stats')}>Your deeds</Button>
        <Button mark="book" large onClick={() => push('help')}>How to play</Button>
        <Button mark="gate" large disabled={saving} onClick={leave}>{saving ? 'Saving…' : 'Save and leave'}</Button>
      </nav>
    </Over>
  );
}

/** What stands in the world's place when it has failed: the game as it was last saved is untouched, and a reload brings it back. */
export function WorldFailed() {
  return (
    <Over
      alert
      title="The world has faltered"
      className="failed"
      foot={<Button kind="main" className="last" autoFocus onClick={() => window.location.reload()}>Reload</Button>}
    >
      <p>Something in the world broke and it could not go on. Your last autosave is safe.</p>
    </Over>
  );
}
