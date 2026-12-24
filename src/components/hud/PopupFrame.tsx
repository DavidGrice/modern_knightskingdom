'use client';
// The standalone (non-tabbed) panel shell: a fixed-min-width parchment with the ✕ close button. The tabbed
// one-stop-menu shell is PanelFrame.
import PanelClose from './PanelClose';

export default function PopupFrame({ minWidth, children }: { minWidth: string; children: React.ReactNode }) {
  return (
    <div className="game-panel clickable" style={{ minWidth }}>
      <PanelClose />
      {children}
    </div>
  );
}
