// CLN-26 · what the player can act on: a Target is what findTarget picks in front of them, its `kind` (one of
// InteractKind) the branch performAction takes when they act on it.

/** every kind of thing the player can act on (findTarget picks one; performAction acts on it) */
export type InteractKind = 'tree' | 'rock' | 'fishing' | 'herb' | 'dig' | 'npc' | 'station' | 'bed' | 'horse' | 'dismount' | 'quintain' | 'cannon' | 'merchant' | 'plot' | 'interior_enter' | 'interior_exit' | 'vigil' | 'raven_help' | 'lore' | 'chest' | 'collect_taxes' | 'gate' | 'travel_board' | 'travel_return' | 'challenge_gate' | 'joust' | 'push_cart' | 'hitch_cart' | 'challenge_cedric' | 'construct' | 'guild_hall' | 'detonate' | 'man_engine' | 'leave_engine' | 'keep_socket' | 'keep_work' | 'buy_ground' | 'workshop' | 'set_part' | 'draw_water' | 'plant_plot' | 'water_plot' | 'climb' | 'climb_down' | 'call_falcon' | 'dungeon_relic' | 'dungeon_captive' | 'talk_companion' | 'examine_skeleton' | 'launch' | 'repair' | 'campaign_gate' | 'campaign_piece' | 'campaign_paint' | 'torch' | 'siege' | 'wayfarer' | 'villager' | 'bind' | 'lock_up' | 'let_go' | 'prisoner' | 'find' | 'hung' | 'chess' | 'deed';

export interface Target {
  id: string;
  label: string;
  actionable: boolean;
  duration: number; // seconds of holding E; 0 = instant
  kind: InteractKind;
  station?: string;
  /** Wave 67 (G-36) · the socket site a keep_socket / keep_work target's socket (its `id`) belongs to. Wave 68: and a
   *  repair target's, when it is a site's piece rather than a building. Wave 69: and a gate target's, the gatehouse */
  site?: string;
  /** G-16b · an instant act the control still down does not repeat: one act a press (a crew hired for gold), where any
   *  other instant act runs again every 0.6 s while it is held */
  once?: boolean;
  /** what can be done all the while, whatever one looks at (get off the horse, let go of the cart, go home): it is told
   *  apart from what is before the player */
  aside?: boolean;
  /** the spot one looks at for it, where it goes by that */
  at?: { x: number; z: number };
}
