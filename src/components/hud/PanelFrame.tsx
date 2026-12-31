'use client';
// The shared close-button + tab-bar + title + scroll shell of the one-stop menu family.
import MenuTabs from './MenuTabs';
import PanelClose from './PanelClose';

export default function PanelFrame({ title, lead, children }: {
  title: React.ReactNode; lead?: React.ReactNode; children: React.ReactNode;
}) {
  // every PanelFrame user is part of the one-stop menu family, so the shared
  // tab bar rides along automatically. `title` is a ReactNode (Equip Villager passes
  // <>Equip {name}</>), and `lead` renders ahead of the close button (the Roster's PortraitFactory).
  return (
    <div className="game-panel clickable menu-family">
      {lead}
      <PanelClose />
      <MenuTabs />
      <h2>{title}</h2>
      <div className="panel-scroll">{children}</div>
    </div>
  );
}
