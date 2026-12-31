'use client';
// The pictures on the walls of the great hall: what one builds for the kingdom, of the loose stones that every level brings.
// One presses a spot of the picture, or one of its parts beside it, and the stones of that color run out from there.
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import Icon from '@/components/ui/icons/Icon';
import { Bar, Button, Part, Tile } from '@/components/ui/kit';
import { PICTURE_GIFTS, giftWords } from '@/game/mosaic/gifts';
import { theThing } from '@/game/mosaic/makings';
import { has, isWhole, levelsOf, type Mosaic } from '@/game/mosaic/mosaic';
import { PICTURES, PICTURE_IDS, PICTURE_STONES, pouredIn, type PictureId } from '@/game/mosaic/pictures';
import { SKILL_IDS } from '@/game/mosaic/plates';
import { STONES_PER_LEVEL, isLaid, partOf, pourable, stonesLeft } from '@/game/mosaic/stones';
import { useGameStore } from '@/game/store/gameStore';
import type { SkillId } from '@/game/types';
import { capital, counted } from '@/lib/words';
import Drawn, { type Paint } from './Drawn';
import PictureBoard from './PictureBoard';
import { paintPicture, pictureAt, pictureFit } from './pictures';
import { SKILL_MARKS } from './plates';
import Side from './Side';
import Things from './Things';
import type { Steps } from './useSteps';
import { partName, partsOf, pouredWords, skillName } from './words';

const NONE: readonly number[] = [], POURING = { pours: true };
/** every place of a picture, for one that is still to be made */
const ALL: ReadonlySet<number> = new Set(Array.from({ length: PICTURE_STONES }, (_, place) => place));

const stonesIn = (m: Mosaic, id: PictureId) => pouredIn(m.poured[id]).size;
/** the picture that one is at: the one that one stands before in the great hall, or that has most, but not all, of its stones */
function begun(m: Mosaic): PictureId {
  const { lookedAt } = useGameStore.getState();
  if (lookedAt && lookedAt !== 'shield') return lookedAt;
  const open = PICTURE_IDS.filter((id) => has(m, id) && !isWhole(m, id)).sort((a, b) => stonesIn(m, b) - stonesIn(m, a));
  return open[0] ?? 'lion';
}

function Small({ id, laid }: { id: PictureId; laid: ReadonlySet<number> }) {
  const paint: Paint = useCallback((g, look, wide, high) => paintPicture(g, look, id, { laid }, pictureFit(wide, high)), [id, laid]);
  return <Drawn paint={paint} aria-hidden="true" />;
}

export default function PicturesTab({ steps }: { steps: Steps }) {
  const mosaic = useGameStore((s) => s.mosaic), xp = useGameStore((s) => s.xp), makeThing = useGameStore((s) => s.makeThing);
  const levels = useMemo(() => levelsOf(xp), [xp]);
  const [id, show] = useState(() => begun(mosaic)), { name, places } = PICTURES[id];
  /** what the pointer or the keyboard is at: a color, and the place it would be poured at */
  const [aim, setAim] = useState<{ skill: SkillId; from?: number } | null>(null), [from, setFrom] = useState<number | null>(null);
  const [said, say] = useState(() => (isWhole(mosaic, id) ? lookWords(id, mosaic) : 'Every level gives you ten loose stones in the color of its skill. Press a spot of the picture, and they run out from there.'));
  const parts = useRef<HTMLDivElement>(null);
  // (a button that has nothing left to do goes dark under whoever pressed it: the keyboard goes on at the parts just below it)
  useLayoutEffect(() => { if (document.activeElement?.matches(':disabled')) parts.current!.querySelector('button')!.focus({ preventScroll: true }); }, [mosaic]);
  const left = useMemo(() => Object.fromEntries(SKILL_IDS.map((skill) => [skill, stonesLeft(mosaic, levels, skill)])) as Record<SkillId, number>, [mosaic, levels]);
  const next = useMemo(() => (aim ? pourable(mosaic, levels, id, aim.skill, aim.from) : NONE), [aim, mosaic, levels, id]);
  const fits = partsOf(id).filter((skill) => left[skill] > 0 && !isLaid(mosaic, id, skill));

  /** pours what there is of these colors into the picture, from a place if one was pressed */
  const pour = (skills: readonly SkillId[], at?: number) => {
    const { getState } = useGameStore, was = getState().mosaic, now = () => getState().mosaic;
    setFrom(at ?? null);
    const told = steps.change(() => { for (const skill of skills) getState().pourStones(id, skill, at); }, {
      otherwise: () => pouredWords(id, was, now()), isGreat: () => partsOf(id).some((skill) => isLaid(now(), id, skill) && !isLaid(was, id, skill)),
    });
    if (told) { say(told); return; }
    const [skill] = skills;
    say(isLaid(was, id, skill) ? `${capital(partName(id, skill))}: every stone lies.` : `You have no loose stones of ${skillName(skill)}. Its next level brings you ${STONES_PER_LEVEL}.`);
  };

  const placeOf = (e: MouseEvent) => {
    const sheet = e.currentTarget as HTMLCanvasElement, box = sheet.getBoundingClientRect(), dots = sheet.width / box.width;
    return pictureAt(pictureFit(sheet.width, sheet.height), (e.clientX - box.left) * dots, (e.clientY - box.top) * dots);
  };
  const over = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return; // (a finger is where it is pressed, and nowhere before)
    const at = placeOf(e);
    setAim((was) => (at === null ? null : was?.from === at ? was : { skill: places[at], from: at }));
  };
  const look = (other: PictureId) => { useGameStore.setState({ lookedAt: null }); show(other); setAim(null); say(lookWords(other, mosaic)); };
  const make = (other: PictureId) => { // (which is no step to take back: the goods are spent)
    makeThing(other);
    if (!has(useGameStore.getState().mosaic, other)) return;
    look(other);
    say(`${capital(theThing(other))} hangs in your hall now. It waits for your stones.`);
  };
  const small = useMemo(() => Object.fromEntries(PICTURE_IDS.map((one) => [one, has(mosaic, one) ? pouredIn(mosaic.poured[one]) : ALL])) as Record<PictureId, ReadonlySet<number>>, [mosaic]);

  return (
    <div className="game-two">
      <div className="ab-board">
        <PictureBoard
          id={id} poured={mosaic.poured[id] ?? ''} next={next} from={from} aria-hidden="true" className="ab-press"
          onPointerMove={over} onPointerLeave={() => setAim(null)}
          onClick={(e) => { const at = placeOf(e); if (at !== null) pour([places[at]], at); }}
        />
      </div>
      <Side said={said}>
        <Part title={`${name} (${stonesIn(mosaic, id)} of ${PICTURE_STONES})`}>
          <div className="ab-does">
            <Button kind="main" mark="hand" disabled={!fits.length} onClick={() => pour(fits)}>Pour them for me</Button>
            <Button kind="quiet" mark="back" disabled={!steps.canUndo(POURING)} onClick={() => { const told = steps.undo(POURING); if (told) say(told); }}>Undo</Button>
          </div>
          <p className="ui-note">{giftWords(PICTURE_GIFTS[id].whole, isWhole(mosaic, id) ? 'It is whole:' : 'When it is whole,')} Each of its parts gives something too. What you pour can be undone until you close this window.</p>
          <div ref={parts} className="ab-parts">
            {partsOf(id).map((skill) => {
              const [laid, of] = partOf(mosaic, id, skill), done = laid === of, aimed = () => setAim({ skill });
              return (
                <Tile
                  key={skill} on={done} aria-pressed={undefined} onClick={() => pour([skill])}
                  onPointerEnter={(e) => { if (e.pointerType !== 'touch') aimed(); }} onPointerLeave={() => setAim(null)} onFocus={aimed} onBlur={() => setAim(null)}
                >
                  <Icon name={done ? 'check' : SKILL_MARKS[skill]} size="1.5rem" />
                  <b>{PICTURES[id].parts[skill]}</b>
                  <small>{giftWords(PICTURE_GIFTS[id].parts[skill]!)}</small>
                  <Bar of="renown" value={laid / of} thin />
                  <small>{done ? `All ${of} stones lie` : `${laid} of ${of} stones, ${left[skill]} loose`}</small>
                </Tile>
              );
            })}
          </div>
        </Part>
        <Part title="Your loose stones">
          <ul className="ab-loose">
            {SKILL_IDS.map((skill) => <li key={skill}><Icon name={SKILL_MARKS[skill]} size="1.5rem" /><b>{left[skill]}</b><span className="ui-unseen"> of {skillName(skill)}</span></li>)}
          </ul>
        </Part>
        <Things
          title="Your pictures" ids={PICTURE_IDS} inUse={id} use={look} make={make} say={say}
          name={(one) => PICTURES[one].name} gives={(one) => giftWords(PICTURE_GIFTS[one].whole, 'When it is whole,')}
          stands={(one) => (isWhole(mosaic, one) ? 'It is whole' : `${stonesIn(mosaic, one)} of ${counted(PICTURE_STONES, 'stone')}`)}
          picture={(one) => <Small id={one} laid={small[one]} />}
        />
      </Side>
    </div>
  );
}

/** what one is told as one turns to a picture */
function lookWords(id: PictureId, m: Mosaic): string {
  const { name } = PICTURES[id], lies = stonesIn(m, id);
  if (isWhole(m, id)) return `${name} is whole. ${giftWords(PICTURE_GIFTS[id].whole)}`;
  return `${name}. ${lies ? `${lies} of its ${PICTURE_STONES} stones lie.` : 'Not a stone of it lies yet.'}`;
}
