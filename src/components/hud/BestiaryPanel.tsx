'use client';
// D16 · The collection book: every foe in the realm, and what you actually
// know about each one.
//
// Entries are filled in by SCANNING (aim at a foe and press the record key),
// not by killing — you have to look at something to learn about it. An
// unrecorded foe still gets a card, greyed with its details withheld, so the
// book reads as a set with gaps rather than hiding how much is left. That is
// the same "show the grid empty rather than replacing it with a sentence"
// rule the UI pack asks for everywhere else.
import { useGameStore } from '@/game/store/gameStore';
import { KIND_LABEL, LOOT_TABLES, maxHpOf, ATTACK_DMG, ATTACK_CD, type EnemyKind } from '@/game/combat';
import { ITEMS } from '@/game/data/items';
import type { ItemId } from '@/game/types';
import { BESTIARY_LORE } from '@/game/data/bestiary';
import { captainPages } from '@/game/captainWords';
import PanelFrame from './PanelFrame';
import KkIcon from '../ui/KkIcon';

/** every foe worth a page. Storm is a duel, not a bestiary entry. */
const KINDS: EnemyKind[] = ['skeleton', 'bandit', 'royal', 'gilbert', 'captain', 'mountedRaider', 'caster', 'shieldedElite', 'siegeCrew', 'cedric'];

export default function BestiaryPanel() {
  const bestiary = useGameStore((s) => s.bestiary);
  // lifetime kills already live in the stats block, keyed by the same kind
  const kills = useGameStore((s) => s.stats.killsByKind);

  const hideouts = useGameStore((s) => s.hideouts);
  const captains = captainPages(hideouts);

  const recorded = KINDS.filter((k) => bestiary.includes(k)).length;

  return (
    <PanelFrame title="Collection Book">
        <div style={{ fontSize: 12, color: 'var(--parchment-dark)', marginBottom: 12 }}>
          Recorded <b style={{ color: 'var(--gold)' }}>{recorded}</b> of {KINDS.length}.
          Aim at a foe out in the field and press the record key to write them up —
          fighting one teaches you nothing you did not stop to look at.
        </div>
        <div className="kk-book">
          {KINDS.map((k) => {
            const known = bestiary.includes(k);
            const loot = (LOOT_TABLES[k] ?? [])
              .map((e) => ITEMS[e.item as ItemId]?.name ?? e.item)
              .join(' · ');
            return (
              <div key={k} className={`kk-book-card ${known ? '' : 'unknown'}`}>
                <div className="kk-book-name">
                  {known ? KIND_LABEL[k] : <><KkIcon name="k-lock" size={12} /> Unrecorded</>}
                </div>
                {known ? (
                  <>
                    <div className="kk-book-row"><span>Vigour</span><b>{maxHpOf(k)}</b></div>
                    <div className="kk-book-row"><span>Attack</span><b>{ATTACK_DMG[k]} dmg / {ATTACK_CD[k]}s</b></div>
                    <div className="kk-book-row"><span>Felled</span><b>{kills[k] ?? 0}</b></div>
                    <div className="kk-book-loot">{BESTIARY_LORE[k].about}</div>
                    {BESTIARY_LORE[k].strength && (
                      <div className="kk-book-loot"><b>Strength:</b> {BESTIARY_LORE[k].strength}</div>
                    )}
                    {BESTIARY_LORE[k].weakness && (
                      <div className="kk-book-loot"><b>Weakness:</b> {BESTIARY_LORE[k].weakness}</div>
                    )}
                    {loot && <div className="kk-book-loot"><b>Carries:</b> {loot}</div>}
                  </>
                ) : (
                  <div className="kk-book-loot">Record one in the field to fill this page in.</div>
                )}
              </div>
            );
          })}
        </div>
        {captains.length > 0 && (
          <>
            <div className="creator-section" style={{ marginTop: 16 }}>Captains of the outlaws</div>
            <div className="kk-book">
              {captains.map(({ id, called, leads, fights, now }) => (
                <div key={id} className={`kk-book-card ${fights ? '' : 'unknown'}`}>
                  <div className="kk-book-name">{called}</div>
                  <div className="kk-book-loot"><b>{leads}</b></div>
                  {fights && <div className="kk-book-loot">{fights}</div>}
                  <div className="kk-book-loot">{now}</div>
                </div>
              ))}
            </div>
          </>
        )}
    </PanelFrame>
  );
}
