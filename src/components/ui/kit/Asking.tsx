'use client';
// A question that has to be answered before anything else, in the game's own window instead of the browser's confirm box.
// `ask` puts it, from anywhere; `Asking` (mounted once, in App) shows it. A real <dialog>: the browser itself keeps the
// keyboard inside it and everything behind it out of reach.
import { useId, useLayoutEffect, useRef } from 'react';
import { create } from 'zustand';
import { Button } from './Button';

interface Question {
  title: string;
  words: string;
  /** what the button says that does it; and the one that does not */
  yes: string;
  no?: string;
  /** it cannot be undone */
  danger?: boolean;
}

interface Asked extends Question {
  /** each question gets a window of its own */
  number: number;
  answer: (yes: boolean) => void;
}

const useAsked = create<{ asked: Asked | null }>(() => ({ asked: null }));
let questions = 0;

/** Puts a question, and tells whether the answer was yes. Escape is a no; so is another question that comes up over it. */
export function ask(question: Question): Promise<boolean> {
  useAsked.getState().asked?.answer(false);
  return new Promise((resolve) => {
    const answer = (yes: boolean) => {
      useAsked.setState({ asked: null });
      resolve(yes);
    };
    useAsked.setState({ asked: { ...question, number: ++questions, answer } });
  });
}

export function Asking() {
  const asked = useAsked((s) => s.asked);
  return asked && <AskedWindow key={asked.number} {...asked} />;
}

function AskedWindow({ title, words, yes, no = 'Go back', danger, answer }: Asked) {
  const box = useRef<HTMLDialogElement>(null);
  const id = useId();
  // (shut while it is still on the page: only then does the browser give the focus back to what had it)
  useLayoutEffect(() => {
    const it = box.current!;
    it.showModal();
    return () => it.close();
  }, []);
  return (
    <dialog
      ref={box}
      className="ui-sheet ui-ask"
      aria-labelledby={`${id}t`}
      aria-describedby={`${id}w`}
      onCancel={() => answer(false)}
      onKeyDown={(e) => e.stopPropagation()} // (the screen behind listens for keys of its own)
    >
      <header className="ui-top"><h1 className="ui-title" id={`${id}t`}>{title}</h1></header>
      <div className="ui-page"><p id={`${id}w`}>{words}</p></div>
      <footer className="ui-foot">
        {/* first, so that it is the one the keyboard starts at */}
        <Button onClick={() => answer(false)}>{no}</Button>
        <Button kind={danger ? 'danger' : 'main'} className="last" onClick={() => answer(true)}>{yes}</Button>
      </footer>
    </dialog>
  );
}
