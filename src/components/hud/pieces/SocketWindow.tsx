'use client';
// What can stand on a foundation, at the spot where one is: only what fits there, with what each takes.
import { useMemo } from 'react';
import { KEEP_PART_BY_ID, partsFor } from '@/game/data/keep';
import { siteById, siteSocket, siteSocketName } from '@/game/sites/sites';
import { useGameStore } from '@/game/store/gameStore';
import { percent } from '@/lib/math';
import GameWindow from '../GameWindow';
import PanelGone from '../PanelGone';
import PieceCard from './PieceCard';

const SPOT = { wall: 'side', corner: 'corner', centre: 'middle' } as const;

export default function SocketWindow() {
  const keep = useGameStore((s) => s.keep), sites = useGameStore((s) => s.sites), at = useGameStore((s) => s.keepSocket), { raiseSitePart } = useGameStore.getState();
  const site = useMemo(() => (at ? siteById({ keep, sites }, at.site) : null), [at, keep, sites]), socket = site && at ? siteSocket(site, at.socket) : null;
  if (!site || !socket) return <PanelGone />;
  const standing = site.parts[socket.id], done = site.built[socket.id] ?? 0;
  return (
    <GameWindow title={siteSocketName(site, socket.id)!}>
      <div className="pc-page">
        {standing ? (
          <>
            <p><b>{KEEP_PART_BY_ID[standing]?.name ?? standing}</b></p>
            <p>{done >= 1 ? 'It stands here, and it is finished.' : `It is ${percent(done)} built. Work on it with your hammer.`}</p>
          </>
        ) : (
          <>
            <p>Choose what to build on this {SPOT[socket.kind]}.</p>
            <div className="pc-all">{partsFor(socket.kind).map((part) => <PieceCard key={part.id} piece={part.piece} name={part.name} words={part.blurb} cost={part.cost} does="Build it" mark="hammer" act={() => raiseSitePart(site.id, socket.id, part.id)} />)}</div>
          </>
        )}
      </div>
    </GameWindow>
  );
}
