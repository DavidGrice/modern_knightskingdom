'use client';
// In-game overlay panel dispatcher: one file per panel, this switch picks the one the store's `panel` field names.
import { useGameStore, type PanelId } from '@/game/store/gameStore';
import { crashIfArmed } from '@/game/crashTest';
import ErrorBoundary from '../ui/ErrorBoundary';
import EmoteWindow from './EmoteWindow';
import CourtTalk from './talk/CourtTalk';
import ShopWindow from './shop/ShopWindow';
import RosterWindow from './roster/RosterWindow';
import TravelWindow from './travel/TravelWindow';
import LoreWindow from './lore/LoreWindow';
import QuestsWindow from './quests/QuestsWindow';
import BuildingWindow from './pieces/BuildingWindow';
import WorkshopWindow from './pieces/WorkshopWindow';
import SocketWindow from './pieces/SocketWindow';
import { OwnLooks, VillagerLooks } from './looks/LooksWindow';
import BookWindow from './lore/BookWindow';
import SatchelWindow from './satchel/SatchelWindow';
import CraftingWindow, { StationWindow } from './crafting/CraftingWindow';
import AbilitiesWindow from './abilities/AbilitiesWindow';
import ForgeWindow from './forge/ForgeWindow';
import Parley from './talk/Parley';
import GuildWindow from './shop/GuildWindow';
import RaidWindow from './lore/RaidWindow';
import EpilogueWindow from './lore/EpilogueWindow';
import PaintJailWindow from './looks/PaintJailWindow';
import MapWindow from './map/MapWindow';
import ChessWindow from './chess/ChessWindow';
import RiddleWindow from './riddle/RiddleWindow';
import Meeting from '../encounters/Meeting';

export default function Panels() {
  const panel = useGameStore((s) => s.panel);
  // F-06 · a panel that throws is closed with a notice, and the game goes on; the boundary is keyed by the panel, so
  // the next one opened starts afresh
  return (
    <ErrorBoundary key={panel} name="panel" fallback={null} onError={closeBrokenPanel}>
      <Panel panel={panel} />
    </ErrorBoundary>
  );
}

function closeBrokenPanel() {
  const st = useGameStore.getState();
  st.setPanel('none');
  st.notify('That panel broke and was closed. The game goes on.');
}

function Station() {
  const station = useGameStore((s) => s.activeStation);
  return station === 'forge' ? <ForgeWindow /> : station ? <StationWindow station={station} /> : <CraftingWindow />;
}

function Panel({ panel }: { panel: PanelId }) {
  if (panel !== 'none') crashIfArmed('panel');
  switch (panel) {
    case 'inventory': return <SatchelWindow />;
    case 'crafting': return <CraftingWindow />;
    case 'quests': return <QuestsWindow />;
    case 'skills': return <AbilitiesWindow />;
    case 'emotes': return <EmoteWindow />;
    case 'dialogue': return <CourtTalk />;
    case 'shop': return <ShopWindow />;
    case 'villagers': return <RosterWindow />;
    case 'travel': return <TravelWindow />;
    case 'chronicle': return <LoreWindow />;
    case 'parley': return <Parley />;
    case 'guild': return <GuildWindow />;
    case 'npcEquip': return <VillagerLooks />;
    case 'stationMenu': return <Station />;
    case 'keepSocket': return <SocketWindow />;
    case 'buildingMenu': return <BuildingWindow />;
    case 'workshop': return <WorkshopWindow />;
    case 'appearance': return <OwnLooks />;
    case 'bestiary': return <BookWindow />;
    case 'raidReport': return <RaidWindow />;
    case 'paintJail': return <PaintJailWindow />;
    case 'meeting': return <Meeting />;
    case 'map': return <MapWindow />;
    case 'chess': return <ChessWindow />;
    case 'riddle': return <RiddleWindow />;
    case 'epilogue': return <EpilogueWindow />;
    default: return null;
  }
}
