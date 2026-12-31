'use client';
// The travel map, at the signpost: the realm with a pin on each place, and beside it the one that one looks at, with who is there and
// the way to it. One travels only by a button there, never by looking.
import { useEffect, useRef, useState } from 'react';
import { Button, Part } from '@/components/ui/kit';
import { ARENA_ENVS } from '@/game/arena';
import { captainOnMap } from '@/game/captainWords';
import { destinationOpen, lockReason } from '@/game/data/campaign';
import { poisForDestination, type Poi } from '@/game/data/npcs';
import { isOwnPlace, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { DUNGEON_UNLOCK_QUEST } from '@/game/dungeon';
import { hideoutOf, quietFor, strengthWords } from '@/game/hideouts';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import { capital, inSentence } from '@/lib/words';
import GameWindow from '../GameWindow';
import Readable from '../shared/Readable';
import PlacePicture from './PlacePicture';
import { SPOTS } from './realm';
import RealmChart, { type Pin } from './RealmChart';

const PLACES = Object.keys(SPOTS);
/** the two that are entered by a door of their own, from home alone, and only by a knight */
const isSealed = (id: string) => id === 'dungeon' || id === 'arena';

const isOpen = (id: string, { visitedWorlds, campaign, completedQuests }: GameState) => (
  isSealed(id) ? completedQuests.includes(DUNGEON_UNLOCK_QUEST) : destinationOpen(id, visitedWorlds, campaign)
);
/** how one stands to a place */
function stateOf(id: string, st: GameState): string {
  if (st.destination === id) return 'you are here';
  if (!isOpen(id, st)) return 'not open to you yet';
  if (st.settlements[id]) return 'yours';
  return isSealed(id) ? 'open to you' : st.visitedWorlds.includes(id) ? 'you have been there' : 'you have not been there yet';
}
/** outlaws who have been found there, and are not beaten */
const outlawsAt = (id: string, { hideouts }: GameState) => { const band = hideoutOf(hideouts, id); return !!band?.scouted && band.strength > 0; };
function pinOf(id: string, st: GameState): Pin {
  const open = isOpen(id, st), here = st.destination === id, outlaws = open && outlawsAt(id, st);
  return {
    id, name: WORLD_DESTINATION_BY_ID[id].name, state: stateOf(id, st) + (outlaws ? ', outlaws hide there' : ''), mark: here ? 'here' : open ? SPOTS[id].mark : 'lock',
    signs: open ? [...(st.settlements[id] ? ['crown' as const] : !here && st.visitedWorlds.includes(id) ? ['check' as const] : []), ...(outlaws ? ['axe' as const] : [])] : [],
  };
}

export default function TravelWindow() {
  const st = useGameStore(), [looksAt, setLooksAt] = useState(() => (st.destination && st.destination in SPOTS ? st.destination : PLACES[0])), side = useRef<HTMLDivElement>(null);
  useEffect(() => { side.current?.scrollTo?.(0, 0); }, [looksAt]);
  return (
    <GameWindow title="Travel map" className="game-still tr-sheet">
      <div className="game-two tr-two">
        <div className="tr-map"><RealmChart pins={PLACES.map((id) => pinOf(id, st))} on={looksAt} onPick={setLooksAt} /></div>
        <div ref={side} className="game-side tr-side" role="region" aria-label="The place you look at" aria-live="polite"><Place key={looksAt} id={looksAt} st={st} /></div>
      </div>
    </GameWindow>
  );
}

function Place({ id, st }: { id: string; st: GameState }) {
  const { name, blurb, thumb } = WORLD_DESTINATION_BY_ID[id], here = st.destination === id, open = isOpen(id, st), { travelTo, enterDungeon, enterArena } = st;
  const away = isSealed(id) && !!st.destination && !here;
  const pois = open && !isSealed(id) ? poisForDestination(id, st.completedQuests, st.hideouts, st.dayCount) : [];
  const band = pois.find(({ kind }) => kind === 'hideout'), goes = pois.filter(({ kind }) => kind !== 'hideout'), hideout = band && hideoutOf(st.hideouts, id)!;
  return (
    <>
      {isOwnPlace(id) ? <PlacePicture id={id} name={name} /> : thumb && <img src={thumb} alt="" className="tr-picture" draggable={false} />}
      <h2 className="ui-head">{name}</h2>
      <Readable name={`About ${name}`} className="tr-about">
      <p>{capital(stateOf(id, st))}.</p>
      <p>{blurb}</p>
      {!open && <p>{isSealed(id) ? 'It is closed until you are a knight.' : lockReason(id)}</p>}
      {away && open && <p>You can only go there from your homestead.</p>}
      {band && hideout && (
        <p>{capital(band.name)}, a band of outlaws, hide here: {band.title}. {strengthWords(hideout.strength, quietFor(hideout, st.dayCount)).effect} {captainOnMap(hideout)}</p>
      )}
      </Readable>
      {id === 'arena' ? open && (
        <div className="tr-rings">
          {ARENA_ENVS.map((ring) => (
            <Part key={ring.id} title={ring.name}><p>{ring.blurb}</p><Button mark="swords" disabled={!!st.destination} onClick={() => enterArena(ring.id)}>Enter {inSentence(ring.name)}</Button></Part>
          ))}
        </div>
      ) : (
        <Button kind="main" mark={here ? 'here' : open ? 'pin' : 'lock'} disabled={here || !open || away} onClick={() => (id === 'dungeon' ? enterDungeon() : travelTo(id))}>
          {here ? 'You are here' : id === 'dungeon' ? 'Go down' : 'Travel there'}
        </Button>
      )}
      {!!goes.length && (
        <Part title="Straight to somebody or something there">
          <div className="tr-goes">{goes.map((poi) => <Button key={poi.id} mark={poi.kind === 'resident' ? 'people' : 'flag'} onClick={() => travelTo(id, poi.id)}>{calledOnMap(poi, st)}</Button>)}</div>
        </Part>
      )}
    </>
  );
}

/** (whom one has not met yet has no name) */
const calledOnMap = ({ kind, id, name }: Poi, { discoveredPois }: GameState): string => (kind !== 'resident' || discoveredPois.includes(id) ? name : 'Somebody you have not met yet');
