'use client';
// A parley at Cedric's camp: what he offers a knight who has sworn to nobody, or to King Leo, and for his own man the errands of the
// rebellion. He is none of the court, but a foe one can also fight there.
import { CASTLE_QUEST } from '@/game/castleState';
import { cedricFinalStandReady, startCedricDuel } from '@/game/cedricSiege';
import { CEDRIC_WORLD } from '@/game/data/world';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { KIND_FIGURE } from '@/game/data/enemies';
import { activeQuestOf, useGameStore, type GameState } from '@/game/store/gameStore';
import { audio } from '@/lib/audio';
import Talk from './Talk';
import { busyWith, errandTopics, type Topic } from './topics';

const game = () => useGameStore.getState();

function fight() {
  game().setPanel('none');
  const last = startCedricDuel(game());
  audio.play('warcry', 0.9);
  audio.playVoice('greeting_cedric', 0.85);
  game().notify(last ? 'Cedric the Bull roars: "This ends here, would-be knight!"' : 'Cedric the Bull sneers: "Come to lose your head, have you?"', true, 'bull');
}

function toJoin({ alliance, betrayedCedric }: GameState): Topic {
  const words = alliance === 'leo' ? 'I leave the King and join you.' : 'I want to join you.';
  if (betrayedCedric) return { id: 'join', mark: 'bull', words, said: { words: 'You turned against me once. I am not fool enough to trust you again.', replies: [] } };
  return {
    id: 'join', mark: 'bull', words,
    said: alliance === 'leo' ? {
      words: 'Break your oath to that King of yours, and ride with me.',
      more: ["Cedric's raiders leave your homestead alone from then on. The crown's knights come for you instead, Richard and Queen Leonora think far less of you, and King Leo never takes you back."],
      replies: [{ words: 'I break my oath. I ride with you.', mark: 'bull', act: () => game().betrayLeo() }],
    } : {
      words: 'Give me your hand on it, and we take this kingdom apart, brick by brick.',
      more: ["Cedric's raiders leave your homestead alone from then on. The crown's knights come for you instead, and Richard and Queen Leonora think less of you."],
      replies: [{ words: 'Here is my hand.', mark: 'bull', act: () => game().pledgeAlliance('cedric') }],
    },
  };
}

const toFight = (last: boolean): Topic => ({
  id: 'fight', mark: 'swords', words: 'I have come to fight you.',
  said: {
    words: last ? 'So be it. One of us does not walk away from this.' : 'You? Then draw, little knight.',
    more: [last ? 'This is his last stand, and he does not stand alone. Beat him, and it is over.' : 'He fights in earnest, but he gets away if you beat him. His last stand comes only after he has laid siege to your homestead.'],
    replies: [{ words: 'I draw my sword.', mark: 'swords', act: fight }],
  },
});

const toLeave: Topic = {
  id: 'leave', mark: 'sword', words: 'I am done with you, Cedric.',
  said: {
    words: 'Think well about what you say next.',
    more: ['You have sworn to nobody then, and can still swear to King Leo if he will have you. An errand of the rebellion is forgotten. Cedric never takes you back.'],
    replies: [{ words: 'I turn against you.', mark: 'sword', act: () => game().betrayCedric() }],
  },
};

export default function Parley() {
  const st = useGameStore(), sworn = st.alliance === 'cedric', busy = busyWith('cedric', st);
  return (
    <Talk
      where={sworn ? 'War council' : WORLD_DESTINATION_BY_ID[CEDRIC_WORLD]?.name ?? "Cedric's camp"}
      who={{ name: 'Cedric the Bull', look: KIND_FIGURE.cedric }}
      words={sworn && st.war.ending ? 'There is my right hand. This crown is heavy, and it itches. What do you have for me?'
        : sworn && activeQuestOf(st.completedQuests)?.id === CASTLE_QUEST ? "King Leo's knights climbed into my castle while I was out here. My own castle! I cannot even get at my other boots. Break that gate for me, and beat them out of there."
        : sworn ? 'There you are. The crown bleeds a little more every day, and you are going to help it along. What do you have for me?'
        : st.alliance === 'leo' ? "Still wearing that gilded fool's colors? Cast them off and swear to me, and every raider between here and the keep answers to you. Or draw your sword, and we settle it that way."
          : "Well, well. Leo's newest little knight, alone in my woods. You have iron in you, I will grant you that. So here is my offer: kneel to that gilded fool in his keep, or ride with me."}
      news={busy ? [busy] : []}
      topics={sworn ? [...errandTopics('cedric', st), ...(st.war.ending ? [] : [toLeave])] : [toJoin(st), toFight(cedricFinalStandReady(st))]}
      bye="I am leaving."
    />
  );
}
