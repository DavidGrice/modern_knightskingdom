'use client';
// G-14b · Richard's workbench at Challenge Ground VI: his jail painted, as he says ("Just click on a colour on this paint
// palette and then on the brick you want to paint") — a colour first, then the door, the window or the battlements. The
// colours are the ones a hero's own looks are picked from: the free swatches and whatever dye rows this save has opened.
// Every control is a button, so the pad, the keyboard and a finger work it as the mouse does.
import { useEffect, useState } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import { swatchIndices } from '@/game/data/dyes';
import { JAIL_PARTS, type JailPart } from '@/game/data/jailSet';
import { loadPalette } from '@/lib/minifig';
import PopupFrame from './PopupFrame';

const PART_LABEL: Record<JailPart, string> = { door: 'The door', window: 'The window', battlements: 'The battlements' };

export default function PaintJailPanel() {
  const jailPaint = useGameStore((s) => s.jailPaint);
  const paintJail = useGameStore((s) => s.paintJail);
  const dyes = useGameStore((s) => s.dyes);
  const [colors, setColors] = useState<[number, number, number][]>([]);
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => { loadPalette().then(setColors); }, []);

  const css = (i: number) => `rgb(${(colors[i] ?? [128, 128, 128]).join(',')})`;

  return (
    <PopupFrame minWidth="min(460px, 94vw)">
      <h2>Paint Richard&rsquo;s Jail</h2>
      <div className="loading-note" style={{ marginBottom: 12 }}>
        Pick a colour, then the brick you want to paint. Paint one over as often as you like: every Richard&rsquo;s Jail you
        have wears these.
      </div>
      <div className="creator-section">The paint palette</div>
      <div className="kk-swatches" style={{ marginBottom: 16 }}>
        {swatchIndices(dyes).map((i) => (
          <button
            key={i}
            type="button"
            aria-label={`Colour ${i}`}
            aria-pressed={picked === i}
            className={`kk-swatch ${picked === i ? 'on' : ''}`}
            style={{ background: css(i) }}
            onClick={() => setPicked(i)}
          />
        ))}
      </div>
      <div className="creator-section">The brick</div>
      <div className="keep-options">
        {JAIL_PARTS.map((part) => {
          const swatch = jailPaint[part];
          return (
            <button
              key={part}
              type="button"
              className="keep-option"
              disabled={picked === null}
              title={picked === null ? 'Pick a colour first' : `Paint ${PART_LABEL[part].toLowerCase()}`}
              onClick={() => picked !== null && paintJail(part, picked)}
            >
              <span
                style={{
                  width: 30, height: 30, flex: 'none', borderRadius: 4, border: '1px solid rgba(0,0,0,0.35)',
                  background: swatch === null ? 'transparent' : css(swatch),
                }}
              />
              <div className="keep-option-body">
                <div className="keep-option-name">{PART_LABEL[part]}</div>
                <div className="keep-option-cost">{swatch === null ? 'Not painted yet' : 'Painted ✓'}</div>
              </div>
            </button>
          );
        })}
      </div>
    </PopupFrame>
  );
}
