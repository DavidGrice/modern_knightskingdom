'use client';
// Somebody one talks to, what they say, and what one can answer, each with its number. It knows nothing of them: who speaks, their
// words and the answers are all it is given. The world goes on behind it, so it stands low and lets one see them.
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { resolveInputDevice } from '@/game/inputMode';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { FigureLook } from '@/game/types';
import type { MarkName } from '@/lib/marks';
import { PortraitFactory, usePortrait } from '../../character/VillagerPortrait';
import Icon from '../../ui/icons/Icon';
import { Button, Person, Sheet } from '../../ui/kit';
import Readable from '../shared/Readable';
import { useKeepsFocus } from '../shared/useKeepsFocus';

/** A robber's question opens by itself, and an answer leads to the next page: a blow or a key meant for what was there before
 *  must not answer it (ms) */
const NOT_AT_ONCE = 350;

/** `id`: which of them it is, where two could have the same words. `not`: it cannot be given now (why is to be read in the window). */
export interface Answer { id?: string; words: string; mark?: MarkName; act: () => void; not?: boolean }

/** their face: one picture for each head there is, whatever else they wear */
function Face({ look: { name, headDonor, headgearColor, bareHead } }: { look: FigureLook }) {
  const url = usePortrait({ name, headDonor, bodyDonor: headDonor, headgearColor, bareHead });
  return url ? <img src={url} alt="" /> : <Icon name="people" />;
}

/** `page`: whatever is another one as soon as something else is said. `more` is to be read under the words, and `children` stand
 *  before the answers: what one chooses first. */
export default function TalkFrame({ where, who, words, more, answers, page, onClose, children }: {
  where: string;
  who?: { name: string; look: FigureLook; what?: ReactNode } | null;
  words: ReactNode;
  more?: ReactNode;
  answers: readonly Answer[];
  page: unknown;
  onClose: () => void;
  children?: ReactNode;
}) {
  const window_ = useRef<HTMLDivElement>(null), since = useRef(0), id = useId();
  const keys = resolveInputDevice(useAppStore((s) => s.settings.inputMode), useGameStore((s) => s.activeInputDevice)) === 'keyboard';
  const answer = useRef<(n: number) => void>(() => {});
  answer.current = (n) => { if (performance.now() - since.current >= NOT_AT_ONCE && !answers[n]?.not) answers[n]?.act(); };

  useKeepsFocus(window_);
  // Each page begins anew, at its top. (The window itself has the focus, and none of the answers: Enter is no answer until one
  // has chosen.)
  useEffect(() => {
    since.current = performance.now();
    window_.current?.focus();
    window_.current?.querySelector('.ui-page')?.scrollTo?.(0, 0);
  }, [page]);
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
      if (!n || e.repeat || document.querySelector('dialog[open]')) return; // (a question of the game's comes first)
      e.preventDefault();
      answer.current(+n - 1);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  return (
    <div ref={window_} className="ui-screen talk" role="dialog" aria-label={who ? who.name : where} aria-describedby={id} tabIndex={-1}>
      <PortraitFactory />
      <Sheet title={where} onClose={onClose}>
        {who && <Person picture={<Face look={who.look} />} name={who.name} what={who.what} />}
        <p id={id} className="talk-words" aria-live="polite">{words}</p>
        {more && <Readable name="What there is to know" className="talk-more">{more}</Readable>}
        <div className="talk-answers">
          {children}
          {answers.map(({ id: which, words: say, mark, not }, n) => (
            <Button key={which ?? say} mark={mark} wide disabled={not} aria-keyshortcuts={n < 9 ? `${n + 1}` : undefined} onClick={() => answer.current(n)}>
              <span>{say}</span>
              {keys && n < 9 && <span className="last" aria-hidden="true">{n + 1}</span>}
            </Button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
