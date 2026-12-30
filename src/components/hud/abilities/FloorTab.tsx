'use client';
// The floor of the great hall: what one has earned. It shows how far each skill has come; the clasps between neighbors, which
// give plates; and the other floors, on which other skills are neighbors.
import { useCallback, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Line, Part } from '@/components/ui/kit';
import { SKILLS, xpForLevel } from '@/game/data/ranks';
import { floorMap } from '@/game/mosaic/floorPlan';
import { CLASP_LEVEL, FLOORS, FLOOR_IDS, neighborsOn, type FloorId } from '@/game/mosaic/floors';
import { FLOOR_GIFTS, giftWords } from '@/game/mosaic/gifts';
import { levelsOf, type Levels } from '@/game/mosaic/mosaic';
import { TALENT_LEVELS, claspOf, plateOf } from '@/game/mosaic/plates';
import { FIELD } from '@/game/mosaic/read';
import { theThing } from '@/game/mosaic/makings';
import { useGameStore } from '@/game/store/gameStore';
import type { SkillId } from '@/game/types';
import { capital, counted, listed } from '@/lib/words';
import Drawn, { type Paint } from './Drawn';
import { floorFit, paintFloor } from './floors';
import { SKILL_MARKS } from './plates';
import Side from './Side';
import Things from './Things';
import type { Steps } from './useSteps';
import { skillName, talentsOfSkill } from './words';

const claspName = (a: SkillId, b: SkillId) => plateOf(claspOf(a, b))!.name;
const isClosed = (pair: readonly [SkillId, SkillId], levels: Levels) => pair.every((skill) => levels[skill] >= CLASP_LEVEL);

function FloorPicture({ id, levels, marks }: { id: FloorId; levels: Levels; marks?: boolean }) {
  const paint: Paint = useCallback((g, look, wide, high) => paintFloor(g, look, id, levels, floorFit(wide, high), marks ?? false), [id, levels, marks]);
  return <Drawn paint={paint} aria-hidden="true" />;
}

export default function FloorTab({ steps }: { steps: Steps }) {
  const xp = useGameStore((s) => s.xp), floor = useGameStore((s) => s.mosaic.floor), awake = useGameStore((s) => s.skillTree);
  const layFloor = useGameStore((s) => s.layFloor), makeThing = useGameStore((s) => s.makeThing);
  const levels = useMemo(() => levelsOf(xp), [xp]), board = useRef<HTMLDivElement>(null);
  const [said, say] = useState('Every level lays a part of your floor. A gem in it opens a talent, and a clasp between two crafts gives a plate for both.');

  /** says what one has pressed: a gem, a clasp, or the home of a skill */
  const press = (e: MouseEvent) => {
    const sheet = board.current!.querySelector('canvas')!, box = sheet.getBoundingClientRect(), dots = sheet.width / box.width, fit = floorFit(sheet.width, sheet.height);
    const x = ((e.clientX - box.left) * dots - fit.x) / fit.s - .5, y = ((e.clientY - box.top) * dots - fit.y) / fit.s - .5;
    const nearest = <T extends { x: number; y: number }>(all: readonly T[], within: number): T | undefined => (
      all.filter((it) => Math.hypot(it.x - x, it.y - y) < within).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]
    );
    const { gems, clasps, homes } = floorMap(floor), gem = nearest(gems, 2), clasp = nearest(clasps, 2.4), home = nearest(homes, 7);
    if (gem) {
      const talent = talentsOfSkill(gem.skill)[gem.tier], need = TALENT_LEVELS[gem.tier];
      const how = awake.includes(talent.id) ? 'It is awake.' : levels[gem.skill] < need ? `${skillName(gem.skill)} level ${need} opens it.` : `It is open. A ${skillName(gem.skill)} field that counts ${FIELD[gem.tier]} on your shield wakes it.`;
      say(`${talent.name}. ${talent.desc} ${how}`);
    } else if (clasp) say(claspWords(clasp.pair, levels));
    else if (home) say(`${skillName(home.skill)}, level ${levels[home.skill]}.`);
  };
  /** another floor: other clasps close on it, and those of the last one take their plates with them */
  const lay = (id: FloorId, act: (id: FloorId) => void) => {
    const told = steps.change(() => act(id), { first: floorWords(id, levels) });
    if (told) say(told);
  };
  const picture = useCallback((id: FloorId) => <FloorPicture id={id} levels={levels} />, [levels]);

  return (
    <div className="game-two">
      <div ref={board} className="ab-board" onClick={press}><FloorPicture id={floor} levels={levels} marks /></div>
      <Side said={said}>
        <Skills levels={levels} />
        <Part title="Clasps">
          <ul className="ui-list">
            {neighborsOn(FLOORS[floor]).map(([a, b]) => {
              const shut = isClosed([a, b], levels), so = (skill: SkillId) => Math.min(levels[skill], CLASP_LEVEL);
              return <Line key={a} mark={shut ? 'check' : 'lock'} name={claspName(a, b)} words={`${skillName(a)} and ${skillName(b)}`} much={shut ? 'Closed' : `${so(a)} and ${so(b)} of ${CLASP_LEVEL}`} />;
            })}
          </ul>
        </Part>
        <Things
          title="Your floors" ids={FLOOR_IDS} inUse={floor} picture={picture} say={say}
          use={(id) => lay(id, layFloor)} make={(id) => lay(id, makeThing)}
          name={(id) => FLOORS[id].name} gives={(id) => giftWords(FLOOR_GIFTS[id])}
        />
      </Side>
    </div>
  );
}

function claspWords([a, b]: readonly [SkillId, SkillId], levels: Levels): string {
  return `${claspName(a, b)}, the clasp between ${skillName(a)} and ${skillName(b)}. ${isClosed([a, b], levels) ? 'It is closed, and gives you a plate that counts for both.' : `It closes when both are at level ${CLASP_LEVEL}, and gives a plate that counts for both.`}`;
}

/** what one is told as a floor is laid */
function floorWords(id: FloorId, levels: Levels): string {
  const closed = neighborsOn(FLOORS[id]).filter((pair) => isClosed(pair, levels)).map(([a, b]) => claspName(a, b));
  const clasps = closed.length ? `It gives you ${counted(closed.length, 'clasp')}: ${listed(closed)}.` : `Other crafts are neighbors on it, and two of them at level ${CLASP_LEVEL} give you a clasp.`;
  return `${capital(theThing(id))} lies in your hall now. ${clasps}`;
}

function Skills({ levels }: { levels: Levels }) {
  const xp = useGameStore((s) => s.xp), unlocks = useGameStore((s) => s.unlocks);
  return (
    <Part title="Your skills">
      <ul className="ui-list">
        {SKILLS.map(({ id, name, unlockFlag }) => {
          if (unlockFlag && !unlocks.includes(unlockFlag)) return <Line key={id} mark="lock" name={name} words="A quest on your way will teach you this." />;
          const from = xpForLevel(levels[id]), to = xpForLevel(levels[id] + 1);
          return <Line key={id} mark={SKILL_MARKS[id]} name={name} words={`${xp[id] - from} of ${to - from} XP to level ${levels[id] + 1}`} much={levels[id]} share={(xp[id] - from) / (to - from)} />;
        })}
      </ul>
    </Part>
  );
}
