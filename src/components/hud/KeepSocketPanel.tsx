'use client';
// J51 · What can stand here.
//
// Opened by walking to a socket on the castle foundation and pressing E, so
// the choice is made AT the corner rather than from a menu of everything. The
// panel only ever offers what fits this socket kind, and each option shows
// its own bill of pieces from the parts bin (J45) — you can see what a turret
// costs in bricks before you commit a corner to it. Wave 67 (G-36): the socket
// is one of a socket site's (game/sites/sites.ts), named with its site.
import { useMemo } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import { KEEP_PART_BY_ID, partsFor } from '@/game/data/keep';
import { siteById, siteSocket } from '@/game/sites/sites';
import { costBill } from '@/game/data/buildables';
import type { ItemId } from '@/game/types';
import { aName } from '@/lib/words';
import PanelGone from './PanelGone';
import PieceThumb from './PieceThumb';
import PopupFrame from './PopupFrame';

export default function KeepSocketPanel() {
  const keep = useGameStore((s) => s.keep);
  const sites = useGameStore((s) => s.sites);
  const at = useGameStore((s) => s.keepSocket);
  const inventory = useGameStore((s) => s.inventory);
  const raise = useGameStore((s) => s.raiseSitePart);
  const site = useMemo(() => (at ? siteById({ keep, sites }, at.site) : null), [at, keep, sites]);
  const socket = site && at ? siteSocket(site, at.socket) : null;

  if (!site || !socket) return <PanelGone />;
  const standing = site.parts[socket.id];
  const built = site.built[socket.id] ?? 0;

  return (
    <PopupFrame minWidth="min(460px, 94vw)">
      <h2>{socket.name}</h2>
      {standing ? (
        <div className="keep-standing">
          <div className="creator-section" style={{ marginBottom: 8 }}>
            {KEEP_PART_BY_ID[standing]?.name ?? standing}
          </div>
          <div className="loading-note">
            {built >= 1
              ? 'Raised and finished. Nothing more to do here.'
              : `Staked out — ${Math.round(built * 100)}% built. Swing a hammer at it.`}
          </div>
        </div>
      ) : (
        <>
          <div className="loading-note" style={{ marginBottom: 12 }}>
            Choose what to raise on this {socket.kind === 'wall' ? 'wall run' : socket.kind === 'corner' ? 'corner' : 'bailey'}.
          </div>
          <div className="keep-options">
            {partsFor(socket.kind).map((part) => {
              const afford = Object.entries(part.cost)
                .every(([id, n]) => (inventory[id as ItemId] ?? 0) >= (n ?? 0));
              return (
                <button
                  key={part.id}
                  className={`keep-option${afford ? '' : ' short'}`}
                  disabled={!afford}
                  onClick={() => raise(site.id, socket.id, part.id)}
                  title={afford ? `Raise ${aName(part.name)}` : 'You are short of pieces'}
                >
                  <PieceThumb type={part.piece} className="keep-option-thumb" />
                  <div className="keep-option-body">
                    <div className="keep-option-name">{part.name}</div>
                    <div className="keep-option-blurb">{part.blurb}</div>
                    <div className="keep-option-cost">
                      {/* CLN-31 · KeepPart has no `pieces` field, so costBill()
                          always takes its fallback-bricks branch here --
                          exactly what this loop computed by hand before
                          (brickFor for the thumb, ITEMS[id]?.icon for the
                          icon, brickLabel(...) for the title text). The
                          title is rebuilt with the "— you have N" suffix
                          this file always showed (unlike BuildBar.tsx's bare
                          title={line.label}). */}
                      {costBill(part).map((line) => {
                        const have = inventory[line.key as ItemId] ?? 0;
                        return (
                          <span
                            key={line.key}
                            className={`b-cost-part${have >= line.qty ? '' : ' short'}`}
                            title={`${line.label} — you have ${have}`}
                          >
                            {line.thumb ? <img className="b-cost-thumb" src={line.thumb} alt="" /> : <span>{line.icon}</span>}
                            {line.qty}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </PopupFrame>
  );
}
