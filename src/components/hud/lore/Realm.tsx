'use client';
// How things stand in the realm, on one page: the player's settlements, with who lives there, who guards them and what they earn; the
// caravans on the road; the outlaws they know of.
import { useEffect } from 'react';
import { Button, Card, Line, Part } from '@/components/ui/kit';
import { ENDINGS } from '@/game/data/endings';
import { HIDEOUT_AT } from '@/game/data/hideouts';
import { HELD_BY, HOLDS_MARK, LEANS } from '@/game/data/war';
import { giverInSentence } from '@/game/data/npcs';
import { grows, PHASES } from '@/game/data/phases';
import { SETTLEMENTS } from '@/game/data/settlements';
import { livesIn } from '@/game/data/villagers';
import { worldEnv } from '@/game/env';
import { garrisonOf, holdsFor, isFree, isWounded, nameOfPlace } from '@/game/garrisons';
import { nextPhase, whatItIs } from '@/game/growing';
import { TAX_COOLDOWN_MS } from '@/game/store/constants';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import type { Settlement } from '@/game/types';
import { holderOf, whyHeld } from '@/game/war';
import { capital, counted, listed } from '@/lib/words';

const minutes = (ms: number) => counted(Math.max(1, Math.ceil(ms / 60_000)), 'minute');

/** what a settlement earns the player just now */
export function earns(s: Settlement, now: number): string {
  if (!isFree(s)) return 'Nothing, as long as the raiders are there.';
  const left = s.lastCollectedAt + TAX_COOLDOWN_MS - now;
  return left > 0 ? `There is gold to collect in ${minutes(left)}.` : 'There is gold to collect.';
}
/** how it is with it: safe, surrounded, or lost */
export function standsHow(world: string, s: Settlement, day: number): string {
  const { siege, lost } = s;
  if (lost) return 'It is lost. Go there and take it back.';
  if (!siege) return 'It is safe.';
  const left = holdsFor(world, s) - (day - siege.day);
  return `Raiders have surrounded it. ${left > 1 ? `It is lost in ${counted(left, 'day')} if nobody drives them off.` : 'It is lost by midnight if nobody drives them off.'}`;
}

/** what comes of it next */
export function growsHow(world: string, s: Settlement): string {
  const next = nextPhase(world, s), giver = giverInSentence(SETTLEMENTS[world].giver);
  if (s.growing) return `They are building. It will be ${PHASES[s.growing.to].name} by tomorrow, if the raiders leave them in peace.`;
  if (next) return `It can become ${next.phase.name}. Talk to ${giver} there.`;
  return s.growthTier ? 'It is as large as it can be for now.' : `It is small still. ${capital(giver)} has errands for you that will help it along.`;
}

function OneSettlement({ world, st }: { world: string; st: Pick<GameState, 'settlements' | 'villagers'> }) {
  const s = st.settlements[world], day = worldEnv.dayCount, folk = st.villagers.filter((v) => v.job !== 'defender' && livesIn(v) === world), guards = garrisonOf(st.villagers, world);
  return (
    <Card title={capital(nameOfPlace(world))}>
      <ul>
        <Line mark={isFree(s) ? 'flag' : 'warn'} name={isFree(s) ? 'Yours' : s.lost ? 'Taken' : 'Under siege'} words={standsHow(world, s, day)} />
        {grows(world) && <Line mark="keep" name={capital(whatItIs(world, s))} words={growsHow(world, s)} />}
        <Line mark="people" name="Who lives there" words={folk.length ? `${listed(folk.map(({ name }) => name))}.` : 'Nobody.'} much={folk.length} />
        <Line
          mark="shield" name="Who guards it" much={guards.length}
          words={guards.length ? `${listed(guards.map((v) => (isWounded(v, day) ? `${v.name} (wounded)` : v.name)))}.` : 'Nobody. Send a defender there from the roster.'}
        />
        <Line mark="coin" name="What it earns" words={earns(s, Date.now())} />
      </ul>
    </Card>
  );
}

export function TheRealm() {
  const settlements = useGameStore((s) => s.settlements), villagers = useGameStore((s) => s.villagers), caravans = useGameStore((s) => s.caravans), hideouts = useGameStore((s) => s.hideouts);
  const known = hideouts.filter((h) => h.scouted), runs = Object.entries(caravans), worlds = Object.keys(settlements);
  const lookAtRealm = useGameStore((s) => s.lookAtRealm), setPanel = useGameStore((s) => s.setPanel);
  useEffect(() => lookAtRealm(), [lookAtRealm]); // (the story asks for a look at this page)
  const war = useGameStore((s) => s.war), holds = Object.keys(LEANS).map((world) => ({ world, holder: holderOf(world, { war, settlements }) }));
  return (
    <>
      {war.ending && (
        <Part title="How the war ended">
          <ul className="lo-ravens"><Line mark={ENDINGS[war.ending.as].mark} name={ENDINGS[war.ending.as].head} words={`The war ended on day ${war.ending.day + 1}.`} /></ul>
          <Button mark="book" onClick={() => setPanel('epilogue')}>Read it again</Button>
        </Part>
      )}
      <Part title="Who holds what">
        <ul className="lo-ravens">
          {holds.map(({ world, holder }) => <Line key={world} mark={HOLDS_MARK[holder]} name={capital(nameOfPlace(world))} words={whyHeld(world, { war, settlements })} much={HELD_BY[holder]} />)}
        </ul>
      </Part>
      <Part title="Your settlements">
        {worlds.length ? <div className="lo-realm">{worlds.map((world) => <OneSettlement key={world} world={world} st={{ settlements, villagers }} />)}</div>
          : <p>You have none yet. Out in the realm there are people who would help you to found one.</p>}
      </Part>
      {runs.length > 0 && (
        <Part title="Your caravans">
          <ul className="lo-ravens">
            {runs.map(([road, { from, to, departedAt, etaMs }]) => {
              const left = departedAt + etaMs - Date.now();
              return <Line key={road} mark="cart" name={`From ${nameOfPlace(from)} to ${nameOfPlace(to)}`} words={left > 0 ? `It is there in ${minutes(left)}.` : 'It is there. Collect its gold at either end.'} />;
            })}
          </ul>
        </Part>
      )}
      {known.length > 0 && (
        <Part title="Outlaws you know of">
          <ul className="lo-ravens">
            {known.map(({ destination, strength }) => (
              <Line key={destination} mark="swords" name={capital(HIDEOUT_AT[destination]?.band ?? 'outlaws')} words={strength ? `They have their camp at ${nameOfPlace(destination)}.` : `Their camp at ${nameOfPlace(destination)} is empty, for now.`} share={strength / 5} />
            ))}
          </ul>
        </Part>
      )}
    </>
  );
}
