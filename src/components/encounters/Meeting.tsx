'use client';
// What somebody says, on the road or at home, and what one can answer: three things at the most, and leaving. It knows nothing of them:
// who speaks, their words and the answers are all it is given (game/encounters/talk.ts puts them there). The world goes on
// behind it, so it stands low and lets one see them.
import { useEffect, useId, useRef } from 'react';
import { useRoad } from '@/game/encounters/folk';
import type { Talk } from '@/game/encounters/types';
import { resolveInputDevice } from '@/game/inputMode';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { capital } from '@/lib/words';
import type { FigureLook } from '@/game/types';
import { PortraitFactory, usePortrait } from '../character/VillagerPortrait';
import Icon from '../ui/icons/Icon';
import { Button, Person, Sheet } from '../ui/kit';
import './meeting.css';

/** A robber's question opens by itself, and an answer leads to the next page: a blow or a key meant for what was there before
 *  must not answer it (ms) */
const NOT_AT_ONCE = 350;

/** their face: one picture for each head there is, whatever else they wear */
function Face({ look: { name, headDonor, headgearColor, bareHead } }: { look: FigureLook }) {
  const url = usePortrait({ name, headDonor, bodyDonor: headDonor, headgearColor, bareHead });
  return url ? <img src={url} alt="" /> : <Icon name="people" />;
}

export default function Meeting() {
  const talk = useRoad((s) => s.talk);
  return talk && <Window talk={talk} />;
}

function Window({ talk }: { talk: Talk }) {
  const { where, who, words, choices, leave } = talk;
  const window_ = useRef<HTMLDivElement>(null), since = useRef(0), id = useId();
  const keys = resolveInputDevice(useAppStore((s) => s.settings.inputMode), useGameStore((s) => s.activeInputDevice)) === 'keyboard';
  const answer = useRef<(n: number) => void>(() => {});
  answer.current = (n) => { if (performance.now() - since.current >= NOT_AT_ONCE) choices[n]?.act(); };

  // Each page begins anew, at its top. (The window itself has the focus, and none of the answers: Enter is no answer until one
  // has chosen.)
  useEffect(() => {
    since.current = performance.now();
    window_.current?.focus();
    window_.current?.querySelector('.ui-page')?.scrollTo?.(0, 0);
  }, [talk]);
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
      if (!n || e.repeat) return;
      e.preventDefault();
      answer.current(+n - 1);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  return (
    <div ref={window_} className="ui-screen meeting" role="dialog" aria-label={who ? capital(who.name) : where} aria-describedby={id} tabIndex={-1}>
      <PortraitFactory />
      <Sheet title={where} onClose={leave}>
        {who && <Person picture={<Face look={who.look} />} name={capital(who.name)} what={who.what} />}
        <p id={id} className="meeting-words" aria-live="polite">{words}</p>
        <div className="meeting-answers">
          {choices.map(({ words: say, mark }, n) => (
            <Button key={say} mark={mark} wide aria-keyshortcuts={`${n + 1}`} onClick={() => answer.current(n)}>
              <span>{say}</span>
              {keys && <span className="last" aria-hidden="true">{n + 1}</span>}
            </Button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
