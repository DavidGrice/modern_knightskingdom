'use client';
// The travel map, at the signposts and behind a button of the large map: the realm with a pin on each place, and beside it the one that
// one looks at, with who is there and how one gets there from here (game/travel/). One travels only by a button there, never by looking.
import { useEffect, useRef, useState } from 'react';
import { Button, Part } from '@/components/ui/kit';
import { ARENA_ENVS } from '@/game/arena';
import { captainOnMap } from '@/game/captainWords';
import { destinationOpen, lockReason } from '@/game/data/campaign';
import { poisForDestination, type Poi } from '@/game/data/npcs';
import { HELD_BY, HOLDS_MARK, LEANS } from '@/game/data/war';
import { isOwnPlace, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { DUNGEON_UNLOCK_QUEST } from '@/game/dungeon';
import { hideoutOf, quietFor, strengthWords } from '@/game/hideouts';
import { clockLabel } from '@/game/env';
import { playerState } from '@/game/playerState';
import { byASignpost } from '@/game/realm/signposts';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import { boundFor, showTheWay } from '@/game/travel/bound';
import { offerTo, setOut } from '@/game/travel/setOut';
import { HOME, isAtHome } from '@/game/travel/ways';
import { holderOf, whyHeld } from '@/game/war';
import { capital, inSentence } from '@/lib/words';
import GameWindow from '../GameWindow';
import Readable from '../shared/Readable';
import PlacePicture from './PlacePicture';
import { SPOTS } from './realm';
import RealmChart, { type Pin } from './RealmChart';

const PLACES = Object.keys(SPOTS);
/** the two that are entered by a door of their own, from home alone, and only by a knight */
const isSealed = (id: string) => id === 'dungeon' || id === 'arena';

const nameOf = (id: string) => (id === HOME ? 'Your home' : WORLD_DESTINATION_BY_ID[id].name);
/** (whoever is out in the open country is at none of them) */
const isHere = (id: string, st: GameState) => (id === HOME ? isAtHome(st.destination, playerState.x, playerState.z) : st.destination === id);
const isOpen = (id: string, { visitedWorlds, campaign, completedQuests }: GameState) => id === HOME || (
  isSealed(id) ? completedQuests.includes(DUNGEON_UNLOCK_QUEST) : destinationOpen(id, visitedWorlds, campaign)
);
/** how one stands to a place */
function stateOf(id: string, st: GameState): string {
  if (isHere(id, st)) return 'you are here';
  if (id === HOME) return 'yours';
  if (!isOpen(id, st)) return 'not open to you yet';
  if (st.settlements[id]) return 'yours';
  const holder = id in LEANS ? holderOf(id, st) : 'nobody';
  if (holder !== 'nobody') return `${HELD_BY[holder]}, and ${st.visitedWorlds.includes(id) ? 'you have been there' : 'you have not been there yet'}`;
  return isSealed(id) ? 'open to you' : st.visitedWorlds.includes(id) ? 'you have been there' : 'you have not been there yet';
}
/** outlaws who have been found there, and are not beaten */
const outlawsAt = (id: string, { hideouts }: GameState) => { const band = hideoutOf(hideouts, id); return !!band?.scouted && band.strength > 0; };
function pinOf(id: string, st: GameState): Pin {
  const open = isOpen(id, st), here = isHere(id, st), outlaws = open && outlawsAt(id, st);
  return {
    id, name: nameOf(id), state: stateOf(id, st) + (outlaws ? ', outlaws hide there' : ''), mark: here ? 'here' : open ? SPOTS[id].mark : 'lock',
    signs: open ? [...(st.settlements[id] ? ['flag' as const] : id in LEANS && holderOf(id, st) !== 'nobody' ? [HOLDS_MARK[holderOf(id, st)]] : !here && st.visitedWorlds.includes(id) ? ['check' as const] : []), ...(outlaws ? ['axe' as const] : [])] : [],
  };
}

export default function TravelWindow() {
  const st = useGameStore(), [looksAt, setLooksAt] = useState(() => (st.destination && st.destination in SPOTS ? st.destination : PLACES[1])), side = useRef<HTMLDivElement>(null);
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
  const { enterDungeon, enterArena, travelTo } = st, here = isHere(id, st), open = isOpen(id, st), name = nameOf(id), { blurb, thumb } = id === HOME ? { blurb: 'Your own land, with all that you have built on it, and the people who live there.', thumb: undefined } : WORLD_DESTINATION_BY_ID[id];
  const away = isSealed(id) && !isAtHome(st.destination, playerState.x, playerState.z) && !here;
  const pois = open && !isSealed(id) && id !== HOME ? poisForDestination(id, st.completedQuests, st.hideouts, st.dayCount) : [];
  const band = pois.find(({ kind }) => kind === 'hideout'), goes = pois.filter(({ kind }) => kind !== 'hideout'), hideout = band && hideoutOf(st.hideouts, id)!;
  const offer = here || !open || isSealed(id) ? null : offerTo(id, st), isBound = boundFor() === id;
  // (within a place one is shown to somebody only from its signpost)
  const goesTo = here ? (byASignpost(st.destination, playerState.x, playerState.z) ? (poi: string) => travelTo(id, poi) : null) : offer?.by ? (poi: string) => setOut(id, poi) : null;
  return (
    <>
      {isOwnPlace(id) ? <PlacePicture id={id} name={name} /> : thumb && <img src={thumb} alt="" className="tr-picture" draggable={false} />}
      <h2 className="ui-head">{name}</h2>
      <Readable name={`About ${name}`} className="tr-about">
      <p>{capital(stateOf(id, st))}.</p>
      <p>{blurb}</p>
      {id in LEANS && <p>{whyHeld(id, st)}</p>}
      {!open && <p>{isSealed(id) ? 'It is closed until you are a knight.' : lockReason(id)}</p>}
      {away && open && <p>You can only go there from your homestead.</p>}
      {band && hideout && (
        <p>{capital(band.name)}, a band of outlaws, hide here: {band.title}. {strengthWords(hideout.strength, quietFor(hideout, st.dayCount)).effect} {captainOnMap(hideout)}</p>
      )}
      {offer && <p>{offer.metres > 0 && `${far(offer.metres)} by road${offer.takes ? `: you would be there at about ${clockLabel(offer.arrives, 10)}` : ''}. `}{offer.why}</p>}
      </Readable>
      {id === 'arena' ? open && (
        <div className="tr-rings">
          {ARENA_ENVS.map((ring) => (
            <Part key={ring.id} title={ring.name}><p>{ring.blurb}</p><Button mark="swords" disabled={away || !!st.destination} onClick={() => enterArena(ring.id)}>Enter {inSentence(ring.name)}</Button></Part>
          ))}
        </div>
      ) : id === 'dungeon' ? (
        <Button kind="main" mark={here ? 'here' : open ? 'key' : 'lock'} disabled={here || !open || away} onClick={() => enterDungeon()}>{here ? 'You are here' : 'Go down'}</Button>
      ) : offer?.isUnseen ? (
        <Button kind="main" mark="pin" onClick={() => { showTheWay(isBound ? null : id); st.setPanel('none'); }}>{isBound ? 'Stop showing the way' : 'Show me the way'}</Button>
      ) : (
        <Button kind="main" mark={here ? 'here' : !open ? 'lock' : offer?.by === 'cart' ? 'cart' : 'horse'} disabled={!offer?.by} onClick={() => setOut(id)}>
          {here ? 'You are here' : offer?.by === 'cart' ? `Take the cart for ${offer.fare} gold` : 'Ride there'}
        </Button>
      )}
      {!!goes.length && (
        <Part title="Straight to somebody or something there">
          <div className="tr-goes">{goes.map((poi) => <Button key={poi.id} mark={poi.kind === 'resident' ? 'people' : 'flag'} disabled={!goesTo} onClick={() => goesTo?.(poi.id)}>{calledOnMap(poi, st)}</Button>)}</div>
        </Part>
      )}
    </>
  );
}
const far = (metres: number): string => (metres < 1000 ? `${Math.round(metres / 50) * 50} meters` : `${(metres / 1000).toFixed(1)} kilometers`);

/** (whom one has not met yet has no name) */
const calledOnMap = ({ kind, id, name }: Poi, { discoveredPois }: GameState): string => (kind !== 'resident' || discoveredPois.includes(id) ? name : 'Somebody you have not met yet');
