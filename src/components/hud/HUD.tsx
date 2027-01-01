'use client';
// What one sees over the world while one plays: which parts of it are there, and when. Where each stands is hud.css's to say,
// how it looks the style's, and what it says its own.
//
// It stands in layers, for some of it is seen over what the rest lies under: the player, their gear and what is before
// them under everything; the words of whoever speaks over the list of the build view; what happens over the open windows too.
import { useRef, type CSSProperties } from 'react';
import { cls } from '@/components/ui/kit';
import { useMeasures } from '@/components/ui/useMeasures';
import { codeLabel } from '@/game/data/keybinds';
import { act } from '@/game/hotkeys';
import { inPlay } from '@/game/inPlay';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import Aim from './Aim';
import Events from './Events';
import Gear from './Gear';
import Goods from './Goods';
import Notices from './Notices';
import Offer from './Offer';
import OrderWheel from './OrderWheel';
import Prompt from './Prompt';
import Status from './Status';
import Subtitles from './Subtitles';
import Task from './Task';
import { useTouchPlay } from './TouchControls';
import TouchMenu from './TouchMenu';
import You, { Hurt } from './You';
import { hudShape } from './folds';
import JourneyVeil from './JourneyVeil';
import RoundMap from './map/RoundMap';

/** how the picture that is being taken is left again: the one thing in it */
function PhotoHint() {
  const key = useAppStore((s) => s.settings.keybinds.photoMode);
  return <div className="ui-screen hud-layer hud-field"><p className="ui-chip small hud-photo"><span>Photo mode</span><kbd className="ui-key">{codeLabel(key)}</kbd><small>to leave it</small></p></div>;
}

/** `saveProblem`: why the game is not saved, if it is not (GameScreen.tsx). */
export default function HUD({ saveProblem = null }: { saveProblem?: string | null }) {
  const rem = useRef<HTMLElement>(null), measures = useMeasures(rem), touch = useTouchPlay();
  const { fold, small, shrink } = hudShape(measures.width / measures.rem, measures.height / measures.rem, touch);
  const photo = useGameStore((s) => s.photoMode), away = useGameStore((s) => s.paused || s.photoMode);
  const building = useGameStore((s) => s.buildMode), open = useGameStore((s) => s.panel !== 'none'), field = useGameStore(inPlay);
  // an open window has the room of what stands behind it: all but the news in a small one, and the player in a close one; and
  // behind the large map, which takes all the room there is, there is no need of the small one
  const large = useGameStore((s) => s.panel === 'map'), you = !building && (!open || (fold === 'wide' && !large)), rest = !large && (!open || !small);
  const layer = (name: string) => ({
    className: cls(name, small && 'small'), style: { '--shrink': shrink } as CSSProperties,
    'data-fold': fold, 'data-touch': touch || undefined, 'data-view': building ? 'above' : open ? 'window' : 'field', 'data-map': large || undefined,
  });
  // (the picture in it is a view of its own, which nobody makes anew at every window: hidden, it rests. So does the map)
  const them = (
    <div className={cls('hud-you', !you && 'gone')}>
      <You rests={away || !you} short={small} />
      {rest && !(small && building) && <Goods />}
      {touch && !open && <TouchMenu />}
    </div>
  );
  return (
    <>
      <JourneyVeil />
      <div className={cls('hud-all', away && 'away')}>
        <div {...layer('ui-screen hud-layer hud-field')}>
          <i ref={rem} className="ui-rem" />
          <Hurt />
          {field && <><Aim /><div className="hud-prompt"><Prompt touch={touch} /></div></>}
          {!small && them}
          <div className={cls('hud-map', !you && 'gone')}>
            <RoundMap rests={away || !you} />
            {touch && field && <button type="button" className="hud-map-large" aria-label="Map" onClick={() => act('minimap')} />}
          </div>
          {field && (
            <div className="hud-gear">
              <div className="hud-quiet"><Prompt aside touch={touch} /><Offer touch={touch} /></div>
              <Gear touch={touch} short={small} />
            </div>
          )}
        </div>
        <div {...layer('ui-screen hud-layer hud-wheel')}><OrderWheel /></div>
        <div {...layer('ui-screen hud-layer hud-said')}><Subtitles /></div>
        <div {...layer('ui-screen hud-layer hud-tidings')}>
          <div className="hud-news">
            {small && them}
            <div className="hud-event"><Events /></div>
            <div className="hud-side">
              {field && <Task short={small} folds={touch} />}
              {rest && <Status problem={saveProblem} today={building && !small} short={small} />}
              <Notices />
            </div>
          </div>
        </div>
      </div>
      {photo && <PhotoHint />}
    </>
  );
}
