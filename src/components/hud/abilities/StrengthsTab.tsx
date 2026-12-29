'use client';
// What one is good at beside the skills: the attributes one puts points into, the perks that come with the ranks, and the
// deeds one has done.
import { ask, Button, Line, Part, Setting, Tile } from '@/components/ui/kit';
import { DEEDS } from '@/game/data/achievements';
import type { AttrId } from '@/game/data/attributes';
import { PERKS } from '@/game/data/perks';
import { ATTR_POINT_EVERY, PLAYER_ATTRS, attrPointsEarned, attrPointsSpent, respecCost } from '@/game/data/playerAttributes';
import { nextRank, perkSlotsEarned, totalSkillLevel } from '@/game/data/ranks';
import { useGameStore } from '@/game/store/gameStore';
import { counted } from '@/lib/words';

export default function StrengthsTab() {
  return (
    <div className="ab-halves">
      <div><Attributes /><Perks /></div>
      <Deeds />
    </div>
  );
}

function Attributes() {
  const levels = useGameStore((s) => totalSkillLevel(s.xp)), attrSpent = useGameStore((s) => s.attrSpent), gold = useGameStore((s) => s.inventory.gold ?? 0);
  const spendAttrPoint = useGameStore((s) => s.spendAttrPoint), respecAttributes = useGameStore((s) => s.respecAttributes);
  const earned = attrPointsEarned(levels), spent = attrPointsSpent(attrSpent), free = earned - spent, cost = respecCost(spent);
  const again = async () => {
    const yes = await ask({
      title: 'Think again?', words: `${spent > 1 ? `All ${spent} points come` : 'Your point comes'} back to you, to be spent anew. It costs ${cost} gold, and you have ${gold}.`, yes: `Pay ${cost} gold`, no: 'Leave them',
    });
    if (yes) respecAttributes();
  };
  return (
    <Part title="Attributes">
      <p className="ui-note">{free > 0 ? `You have ${counted(free, 'point')} to spend.` : `The next point comes at ${(earned + 1) * ATTR_POINT_EVERY} levels in all. You have ${levels}.`}</p>
      {PLAYER_ATTRS.map(({ id, label, blurb }: { id: AttrId; label: string; blurb: string }) => (
        <Setting key={id} name={`${label} ${attrSpent[id] ?? 0}`} hint={blurb}>
          <Button mark="plus" disabled={free <= 0} aria-label={`One more point for ${label}`} onClick={() => spendAttrPoint(id)} />
        </Setting>
      ))}
      {spent > 0 && (
        <div className="ab-does">
          <Button kind="quiet" mark="back" disabled={gold < cost} onClick={again}>Take the points back</Button>
          {gold < cost && <span className="ui-note">That costs {cost} gold. You have {gold}.</span>}
        </div>
      )}
    </Part>
  );
}

function Perks() {
  const xp = useGameStore((s) => s.xp), quests = useGameStore((s) => s.completedQuests), captures = useGameStore((s) => s.cedricCaptures);
  const perks = useGameStore((s) => s.perks), choosePerk = useGameStore((s) => s.choosePerk);
  const free = perkSlotsEarned(xp, quests, captures) - perks.length, next = nextRank(totalSkillLevel(xp), quests, captures);
  const open = PERKS.filter(({ id }) => !perks.includes(id));
  const choose = (which: typeof PERKS) => (
    <div className="ui-tiles">
      {which.map(({ id, name, desc }) => (
        <Tile
          key={id} on={false}
          onClick={async () => { if (await ask({ title: name, words: `${desc} You keep it for good.`, yes: 'Choose it', no: 'Not this one' })) choosePerk(id); }}
        >
          <b>{name}</b>
          <small>{desc}</small>
        </Tile>
      ))}
    </div>
  );
  return (
    <Part title="Perks">
      <p className="ui-note">
        {free > 0 ? `Your rank gives you ${counted(free, 'new perk')} to choose.` : next ? `The rank of ${next.rank.name} brings the next one.` : 'You have the highest rank there is, and all the perks that come with it.'}
      </p>
      {perks.length > 0 && <ul className="ui-list">{PERKS.filter(({ id }) => perks.includes(id)).map(({ id, name, desc }) => <Line key={id} mark="check" name={name} words={desc} />)}</ul>}
      {free > 0 && (
        <>
          {choose(open.filter(({ tradeoff }) => !tradeoff))}
          <p className="ui-note ab-or">Or one that has its price:</p>
          {choose(open.filter(({ tradeoff }) => tradeoff))}
        </>
      )}
    </Part>
  );
}

function Deeds() {
  const deeds = useGameStore((s) => s.deeds);
  return (
    <Part title={`Deeds (${deeds.length} of ${DEEDS.length})`}>
      <ul className="ui-list">
        {DEEDS.map(({ id, name, desc }) => <Line key={id} mark={deeds.includes(id) ? 'check' : 'lock'} name={name} words={<>{desc}{deeds.includes(id) && <span className="ui-unseen"> Done.</span>}</>} />)}
      </ul>
    </Part>
  );
}
