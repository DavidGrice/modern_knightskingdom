'use client';
// The hall of a guild: what it is and what one is in it, its store and its work. Both are for its members, but work once begun can
// be handed in, or given up, by somebody who has changed their guild since.
import { useState } from 'react';
import { Button, Card, Line, Part, Steps, Tabs } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { CHALLENGES, challengeProgress } from '@/game/data/challenges';
import { GUILD_BY_ID, GUILD_BY_WORLD, guildEligible, guildMaxRank, guildRankIndex, SWITCH_TITHE } from '@/game/data/guilds';
import { useGameStore } from '@/game/store/gameStore';
import GameWindow from '../GameWindow';
import PanelGone from '../PanelGone';
import Readable from '../shared/Readable';
import { busyWith, errandTopics } from '../talk/topics';
import { ToBuy } from './Wares';

type Guild = (typeof GUILD_BY_ID)[string];

/** What a guild teaches gets better at its highest rank. (The numbers are those of the places that act on it, by `atGuildMaxRank`.) */
const AT_THE_TOP: Readonly<Record<string, string>> = {
  woodsmen: 'the chance is 30%',
  miners: 'the chance is 75%',
  anglers: 'the fish bite sooner still',
  builders: 'it counts 45% extra',
  knights: 'they do 2 more',
};

export default function GuildWindow() {
  const destination = useGameStore((s) => s.destination), mine = useGameStore((s) => s.guild), errandOf = useGameStore((s) => s.sideQuest?.npcId);
  const [page, setPage] = useState('hall'), guild = destination ? GUILD_BY_WORLD[destination] : null;
  if (!guild) return <PanelGone />;
  const member = mine === guild.id, { buyGuildOffer } = useGameStore.getState();
  const tabs = [
    { id: 'hall', name: 'The guild', mark: guild.mark },
    ...(member ? [{ id: 'store', name: 'Store', mark: 'coin' as const }] : []),
    ...(member || errandOf === guild.id ? [{ id: 'work', name: 'Work', mark: 'scroll' as const }] : []),
  ];
  const at = tabs.some(({ id }) => id === page) ? page : 'hall';
  return (
    <GameWindow title={guild.name} page={at} className={at === 'store' ? 'game-still' : undefined} tabs={<Tabs tabs={tabs} on={at} onPick={setPage} label={guild.name} />}>
      {at === 'hall' && <Hall guild={guild} />}
      {at === 'store' && <Store guild={guild} onBuy={(item, qty, price) => buyGuildOffer(guild.id, item, qty, price)} />}
      {at === 'work' && <Work guild={guild} member={member} />}
    </GameWindow>
  );
}

const useRank = (guild: Guild) => {
  const standing = useGameStore((s) => s.guildRanks[guild.id] ?? 0), at = guildRankIndex(guild, standing);
  return { standing, at, rank: guild.rankTitles[at], next: guild.rankTitles[at + 1] };
};

function Hall({ guild }: { guild: Guild }) {
  const stats = useGameStore((s) => s.stats), mine = useGameStore((s) => s.guild), gold = useGameStore((s) => s.inventory.gold ?? 0), { joinGuild } = useGameStore.getState();
  const { standing, rank, next } = useRank(guild), member = mine === guild.id, top = guild.rankTitles[guildMaxRank(guild)].title;
  const challenge = CHALLENGES.find(({ id }) => id === guild.challengeId)!, [{ label, threshold }] = challenge.tiers, { value } = challengeProgress(challenge, stats);
  const proven = guildEligible(guild, stats), poor = !!mine && gold < SWITCH_TITHE;
  return (
    <div className="sh-hall">
      <Readable name="What its members learn" className="sh-learn">
        <p>&quot;{guild.blurb}&quot;</p>
        <Part title="What its members learn">
        <ul className="ui-list"><Line mark={guild.mark} name={guild.passiveLabel} words={`${guild.passiveDesc} At the rank of ${top}, ${AT_THE_TOP[guild.id]}.`} /></ul>
        </Part>
      </Readable>
      <Part title={member ? 'What you are here' : 'To become a member'}>
        {member ? (
          <Readable name="What you are here"><ul className="ui-list">
            <Line
              mark="flag" name={rank.title} words={next ? `The next rank is ${next.title}. You rise by doing work for the guild.` : 'There is no higher rank in this guild.'}
              much={next ? `${standing} of ${next.min}` : standing} share={next ? (standing - rank.min) / (next.min - rank.min) : 1}
            />
          </ul></Readable>
        ) : (
          <>
            <Steps steps={[{ id: label, words: `${label}: ${threshold} ${challenge.unit}`, have: Math.min(value, threshold), need: threshold }]} />
            {mine && <p>You belong to the {GUILD_BY_ID[mine]?.name ?? mine}. One can be in one guild at a time, and to change costs {SWITCH_TITHE} gold.</p>}
            {proven && poor && <p>You need {SWITCH_TITHE - gold} more gold.</p>}
            <Button kind="main" mark="flag" disabled={!proven || poor} onClick={() => joinGuild(guild.id)}>{mine ? `Change to this guild for ${SWITCH_TITHE} gold` : 'Join this guild'}</Button>
          </>
        )}
      </Part>
    </div>
  );
}

function Store({ guild, onBuy }: { guild: Guild; onBuy: (...ware: [item: Guild['vendor'][number]['item'], qty: number, price: number]) => void }) {
  const { at } = useRank(guild);
  return (
    <ToBuy
      wares={guild.vendor.map(({ item, qty, price, minRank = 0 }) => ({ item, qty, price, not: minRank > at ? `From the rank of ${guild.rankTitles[minRank].title}` : undefined }))}
      onBuy={({ item, qty, price }) => onBuy(item, qty, price)}
    />
  );
}

function Work({ guild, member }: { guild: Guild; member: boolean }) {
  const st = useGameStore(), named = useControlNames(), all = errandTopics(guild.id, st).filter(({ id }) => member || id === 'yours');
  if (!all.length) return <p>{busyWith(guild.id, st) ?? 'The guild has no work for you just now.'}</p>;
  return (
    <div className="sh-work">
      {all.map(({ id, words, said }) => (
        <Card key={id} title={words}>
          {said!.steps && <Steps steps={said!.steps} />}
          {said!.more?.map((line) => <p key={line}>{named(line)}</p>)}
          <div className="sh-does">{said!.replies.map((reply) => <Button key={reply.words} mark={reply.mark} disabled={reply.not} onClick={reply.act}>{reply.words}</Button>)}</div>
        </Card>
      ))}
    </div>
  );
}
