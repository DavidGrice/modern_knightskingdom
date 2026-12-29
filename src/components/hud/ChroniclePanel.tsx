'use client';
// The Chronicle: what has happened in the realm of late, a day at a time (game/chronicle.ts), and under it
// a growing record of genuine voice lines from the original
// game's challenge/tutorial voice-over bank, collected as you meet each
// court NPC's one-time lore introduction (see data/npcs.ts's loreLines and
// gameStore's loreSeen). Not paraphrased — every line here is transcribed
// verbatim from the real .wav it plays.
import { useGameStore } from '@/game/store/gameStore';
import PanelFrame from './PanelFrame';
import { HAPPENINGS } from '@/game/data/happenings';
import { NPCS } from '@/game/data/npcs';
import type { Happening } from '@/game/types';
import { audio } from '@/lib/audio';

/** What happened, the last day first: its number, and what is told of it. (A save from a newer game may know of things that
 *  this one has no words for.) */
export function daysOf(chronicle: readonly Happening[]): [day: number, told: string[]][] {
  const days = new Map<number, string[]>();
  for (const h of chronicle.toReversed()) {
    const told = HAPPENINGS[h.kind]?.chronicle(h);
    if (told) days.set(h.day, [...(days.get(h.day) ?? []), told]);
  }
  return [...days];
}

export default function ChroniclePanel() {
  const days = daysOf(useGameStore((s) => s.chronicle));
  const loreSeen = useGameStore((s) => s.loreSeen);

  const chroniclers = NPCS.filter((n) => n.loreLines?.length);
  const totalLines = chroniclers.reduce((t, n) => t + (n.loreLines?.length ?? 0), 0);
  const recordedLines = chroniclers
    .filter((n) => loreSeen.includes(n.id))
    .reduce((t, n) => t + (n.loreLines?.length ?? 0), 0);

  return (
    <PanelFrame title="The Chronicle">
      <div className="creator-section">What has happened of late</div>
      {days.length ? days.map(([day, told]) => (
        <div key={day} className="quest-item">
          <div className="q-name">Day {day + 1}</div>
          {told.map((line, i) => <div key={i} className="q-desc">{line}</div>)}
        </div>
      )) : <div className="quest-item"><div className="q-desc">Nothing yet that anybody would write down.</div></div>}
      <div className="creator-section" style={{ marginTop: 22 }}>What was said to you</div>
      <div style={{ fontSize: 13, color: 'var(--parchment-dark)', fontStyle: 'italic', marginBottom: 14 }}>
        Genuine words spoken by those you've met, drawn from Knights' Kingdom's own telling — not
        a paraphrase, the record verbatim. Recorded: {recordedLines} / {totalLines} lines.
      </div>
      {chroniclers.map((npc) => {
        const recorded = loreSeen.includes(npc.id);
        return (
          <div key={npc.id} style={{ display: 'flex', gap: 14, marginBottom: 18 }}>
            <img
              src={npc.portrait}
              alt={npc.name}
              style={{
                width: 56, height: 50, objectFit: 'contain', flexShrink: 0,
                border: '1px solid var(--gold-dim)', borderRadius: 8,
                background: 'rgba(0,0,0,0.3)', opacity: recorded ? 1 : 0.4,
              }}
            />
            <div style={{ flex: 1 }}>
              <div style={{ color: 'var(--gold)', fontSize: 16, letterSpacing: 0.5, marginBottom: 6 }}>
                {npc.name}
              </div>
              {recorded ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {npc.loreLines!.map((line, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                      <button
                        className="menu-btn small"
                        style={{ margin: 0, width: 'auto', flex: '0 0 auto', padding: '2px 8px' }}
                        onClick={() => audio.playVoice(line.sound, 0.9)}
                        title="Replay"
                      >
                        ▶
                      </button>
                      <div style={{ fontSize: 13.5, lineHeight: 1.5, flex: '1 1 auto', minWidth: 0 }}>
                        “{line.text}”
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 13, color: 'var(--parchment-dark)' }}>
                  🔒 Not yet recorded — speak with {npc.name} to add their words to the Chronicle.
                </div>
              )}
            </div>
          </div>
        );
      })}
    </PanelFrame>
  );
}
