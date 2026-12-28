'use client';
// One's deeds, from a game that rests: all that a life on the holdfast has come to, the foes beaten, and the challenges.
import { useState } from 'react';
import { CHALLENGES, challengeProgress } from '@/game/data/challenges';
import { KIND_LABEL, type EnemyKind } from '@/game/data/enemies';
import { QUESTS } from '@/game/data/quests';
import { nextRank, RANKS, rankFromTotalLevel, totalSkillLevel } from '@/game/data/ranks';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { LifetimeStats } from '@/game/types';
import type { MarkName } from '../../ui/icons/marks';
import { Bar, Line, Part, Sheet, Tabs } from '../../ui/kit';
import { useStackEscape } from '../useStackEscape';

/** "26 min", "3 h 5 min" */
export function lasted(seconds: number): string {
  const minutes = Math.floor(seconds / 60), hours = Math.floor(minutes / 60);
  return hours ? `${hours.toLocaleString()} h ${minutes % 60} min` : `${minutes} min`;
}

/** "840 m", "12.4 km" */
export const farGone = (metres: number): string => (metres < 999.5 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`);

const many = (count: number) => count.toLocaleString();

/** Lines of a list, each with a bar as long as its share of the greatest. */
function Shares({ of }: { of: { name: string; count: number; mark?: MarkName }[] }) {
  const most = Math.max(1, ...of.map(({ count }) => count));
  return (
    <ul className="ui-list deeds">
      {of.map(({ name, count, mark }) => <Line key={name} name={name} mark={mark} much={many(count)} share={count / most} />)}
    </ul>
  );
}

/** What the next rank asks for, in a sentence. */
function wanted(next: ReturnType<typeof nextRank>): string {
  if (!next) return 'There is no higher rank in the realm.';
  const { rank, levels, quest, capture } = next;
  const wants = [
    levels && `${levels} more ${levels === 1 ? 'level' : 'levels'} of skill`,
    quest && `the quest ${QUESTS.find(({ id }) => id === quest)!.name}`,
    capture && 'Cedric in chains',
  ].filter(Boolean).join(' and ');
  return `${wants[0].toUpperCase()}${wants.slice(1)} will make you a ${rank.name}.`;
}

function LifePage({ stats }: { stats: LifetimeStats }) {
  const name = useGameStore((s) => s.character?.name);
  const total = useGameStore((s) => totalSkillLevel(s.xp));
  const quests = useGameStore((s) => s.completedQuests);
  const captures = useGameStore((s) => s.cedricCaptures);
  const day = useGameStore((s) => s.dayCount) + 1;
  const { tree = 0, rock = 0, fishing = 0, herb = 0 } = stats.nodesHarvested;
  const rank = rankFromTotalLevel(total, quests, captures), next = nextRank(total, quests, captures);
  return (
    <>
      <p>{name}, {rank.name} of the realm, on day {many(day)}</p>
      <ol className="ranks">
        {RANKS.map((r) => (
          <li key={r.name} aria-current={r === rank ? 'step' : undefined} className={r.minTotalLevel > rank.minTotalLevel ? 'ahead' : undefined}>
            <Bar of="renown" thin value={r === next?.rank ? next.along : r.minTotalLevel > rank.minTotalLevel ? 0 : 1} />
            {r.name}
          </li>
        ))}
      </ol>
      <p className="ui-note">{wanted(next)}</p>
      <ul className="ui-list deeds">
        <Line mark="hours" name="Time played" much={lasted(stats.playtimeSec)} />
        <Line mark="boot" name="Distance traveled" much={farGone(stats.distanceMeters)} />
        <Line mark="keep" name="Pieces built" much={many(stats.buildingsPlaced)} />
        <Line mark="sack" name="Goods gathered" much={many(stats.resourcesGathered)} />
        <Line mark="swords" name="Foes beaten" much={many(stats.kills)} />
        <Line mark="key" name="Crypts cleared" much={many(stats.dungeonsCleared)} />
        <Line mark="hammer" name="Things crafted" much={many(stats.itemsCrafted)} />
        <Line mark="coin" name="Gold earned" much={many(stats.goldEarnedLifetime)} />
      </ul>
      <Part title="From the land">
        <Shares
          of={[
            { name: 'Trees felled', count: tree, mark: 'wood' }, { name: 'Rocks broken', count: rock, mark: 'stone' },
            { name: 'Fish caught', count: fishing, mark: 'fish' }, { name: 'Herbs picked', count: herb, mark: 'herb' },
          ]}
        />
      </Part>
    </>
  );
}

const FOES = Object.keys(KIND_LABEL) as EnemyKind[];

const FoesPage = ({ stats }: { stats: LifetimeStats }) => (
  <Shares of={FOES.map((kind) => ({ name: KIND_LABEL[kind], count: stats.killsByKind[kind] ?? 0 }))} />
);

const CHALLENGE_MARKS: Record<string, MarkName> = {
  woodcutter: 'axe', quarrier: 'pick', angler: 'rod', herbalist: 'herb', architect: 'keep', monster_hunter: 'swords', dungeon_delver: 'key',
  golden_fortune: 'coin', artisan: 'hammer',
};

const LEVELS = ['I', 'II', 'III'];

function ChallengesPage({ stats }: { stats: LifetimeStats }) {
  return (
    <ul className="ui-list deeds">
      {CHALLENGES.map((challenge) => {
        const { id, name, unit, tiers } = challenge;
        const { value, tierIndex, next, prevThreshold } = challengeProgress(challenge, stats);
        return (
          <Line
            key={id}
            mark={CHALLENGE_MARKS[id]}
            name={tiers[tierIndex]?.label ?? name}
            words={`${unit[0].toUpperCase()}${unit.slice(1)}. ${next ? `${many(next.threshold - value)} more for level\u00a0${LEVELS[tierIndex + 1]}.` : 'Mastered.'}`}
            much={many(value)}
            share={next ? (value - prevThreshold) / (next.threshold - prevThreshold) : 1}
          />
        );
      })}
    </ul>
  );
}

const PAGES = [
  { id: 'life', name: 'Life', mark: 'hours', Page: LifePage },
  { id: 'foes', name: 'Foes', mark: 'swords', Page: FoesPage },
  { id: 'challenges', name: 'Challenges', mark: 'crown', Page: ChallengesPage },
] as const;

export default function DeedsStack() {
  const pop = useAppStore((s) => s.pop);
  useStackEscape(pop);
  const stats = useGameStore((s) => s.stats);
  const [open, setOpen] = useState<(typeof PAGES)[number]['id']>('life');
  const { name, Page } = PAGES.find(({ id }) => id === open)!;
  return (
    <Sheet title="Your deeds" tabs={<Tabs label="Your deeds" tabs={PAGES} on={open} onPick={setOpen} />} page={name} onClose={pop}>
      <Page stats={stats} />
    </Sheet>
  );
}
