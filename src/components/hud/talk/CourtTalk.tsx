'use client';
// A talk with one of the court, or with whoever lives somewhere: what they have to tell when one meets them for the first time, line
// by line in their own voice, and from then on a greeting and all there is to talk about.
import { useEffect, useMemo, useState } from 'react';
import { useControlNames } from '@/components/ui/useControlNames';
import { campaignClaims } from '@/game/campaign';
import { NPC_BY_ID, type NpcDef } from '@/game/data/npcs';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { activeQuestOf, useGameStore } from '@/game/store/gameStore';
import { lineOf } from '@/game/data/voiceLines';
import { helloNow } from '@/game/villageVoices';
import { folkSpeaks, say } from '@/game/voices';
import { audio } from '@/lib/audio';
import { pick } from '@/lib/rng';
import PanelGone from '../PanelGone';
import { standingWith } from '../quests/errandBook';
import Talk from './Talk';
import TalkFrame from './TalkFrame';
import { courtNews, courtTopics } from './topics';

export default function CourtTalk() {
  const id = useGameStore((s) => s.dialogueNpc), npc = id ? NPC_BY_ID[id] : null;
  return npc ? <With key={npc.id} npc={npc} /> : <PanelGone />;
}

function With({ npc }: { npc: NpcDef }) {
  const st = useGameStore(), named = useControlNames(), { id, loreLines, repTitles, greetSound, lines } = npc;
  // A conversation that Richard's challenge has (game/campaign.ts): its lines are what one is met with, so nothing is said here, and
  // what they have to tell waits for a later meeting. Taken as the window opens.
  const [claimed] = useState(() => campaignClaims(id, st.destination, st.campaign));
  const line = useMemo(() => pick(lines), [lines]);
  const [story] = useState(() => (claimed || st.loreSeen.includes(id) ? [] : loreLines ?? [])), [told, setTold] = useState(0);
  // one line is heard as it opens, theirs or a greeting, and none once it is shut
  useEffect(() => {
    if (claimed) return;
    const greets = () => audio.playVoice(story[0]?.sound ?? greetSound, 0.9);
    // (the folk have voices of their own: the very words that are read, or the hour's greeting)
    if (greetSound === 'villager' && !story.length) {
      const who = folkSpeaks(npc.name, npc.config);
      say(who, lineOf(who.voice, line) ?? helloNow(), { words: null, cuts: true, or: greets });
    } else greets();
    return () => audio.stopVoice();
  }, []);

  const rep = st.reputation[id] ?? 0, is = standingWith(npc, rep), next = repTitles?.find(({ min }) => min > rep);
  const frame = {
    // (where one meets them, which can be another place than where they live)
    where: st.destination ? WORLD_DESTINATION_BY_ID[st.destination]?.name ?? 'A talk' : 'At your homestead',
    who: { name: npc.name, look: npc.config, what: npc.title },
  };
  if (told < story.length) {
    const goOn = (to: number) => {
      if (to < story.length) audio.playVoice(story[to].sound, 0.9);
      else { audio.stopVoice(); st.markLoreSeen(id); }
      setTold(to);
    };
    return (
      <TalkFrame
        {...frame} page={told} words={story[told].text} more={story.length > 1 && <p>{told + 1} of {story.length}</p>} onClose={() => st.setPanel('none')}
        answers={[
          { words: told + 1 < story.length ? 'Go on.' : 'I see.', mark: 'arrow', act: () => goOn(told + 1) },
          ...(told + 1 < story.length ? [{ words: 'I have heard enough.', mark: 'close' as const, act: () => goOn(story.length) }] : []),
        ]}
      />
    );
  }
  const quest = id === 'king' ? activeQuestOf(st.completedQuests) : null;
  return (
    <Talk
      {...frame} words={line} topics={courtTopics(npc, st)} bye="Farewell."
      news={[
        ...(quest ? [`Your next quest is "${quest.name}". ${named(quest.description)}`] : []),
        ...(is ? [`To them you are: ${is}.`] : []),
        ...(next ? [`Your standing with them is ${rep}. At ${next.min} you are: ${next.title}.`] : []),
        ...courtNews(npc, st),
      ]}
    />
  );
}
